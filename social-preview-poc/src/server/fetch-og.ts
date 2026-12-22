import { lookup as dnsLookup } from 'node:dns/promises';
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { isIP } from 'node:net';
import { parseOg, type OgMetadata } from './og.js';
import { isPublicAddress } from './ssrf.js';

const MAX_REDIRECTS = 3;
const MAX_BYTES = 1_000_000;
const TIMEOUT_MS = 5_000;
const USER_AGENT = 'SocialPreviewPOC/0.1 (+link-preview)';

export class FetchOgError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

type Pinned = { readonly address: string; readonly family: number };

/**
 * Resolves the host once, requires every address to be public, and returns the first one.
 * The connection is then made to that exact address, so DNS cannot change between check and use.
 */
const resolvePublic = async (url: URL): Promise<Pinned> => {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const literal = isIP(host);
  const addresses = literal ? [{ address: host, family: literal }] : await dnsLookup(host, { all: true });
  if (addresses.length === 0 || !addresses.every((entry) => isPublicAddress(entry.address))) {
    throw new FetchOgError('Target resolves to a non-public address', 422);
  }
  const [first] = addresses;
  if (!first) throw new FetchOgError('Target did not resolve', 422);
  return { address: first.address, family: first.family };
};

type Response = { readonly status: number; readonly location: string | null; readonly contentType: string; readonly body: string };

/** One GET to a pinned address with a total deadline and a byte cap. Redirects are not followed here. */
const getPinned = (url: URL, pinned: Pinned): Promise<Response> =>
  new Promise((resolve, reject) => {
    const send = url.protocol === 'https:' ? httpsRequest : httpRequest;
    const req = send(
      url,
      {
        method: 'GET',
        headers: {
          'user-agent': USER_AGENT,
          accept: 'text/html,application/xhtml+xml',
          'accept-encoding': 'identity',
        },
        lookup: (_hostname, _options, callback) => callback(null, pinned.address, pinned.family),
      },
      (res: IncomingMessage) => {
        const chunks: Buffer[] = [];
        let total = 0;
        res.on('data', (chunk: Buffer) => {
          total += chunk.byteLength;
          chunks.push(chunk);
          if (total >= MAX_BYTES) res.destroy();
        });
        const finish = () =>
          resolve({
            status: res.statusCode ?? 0,
            location: res.headers['location'] ?? null,
            contentType: res.headers['content-type'] ?? '',
            body: new TextDecoder('utf-8').decode(Buffer.concat(chunks).subarray(0, MAX_BYTES)),
          });
        res.on('end', finish);
        res.on('close', finish);
        res.on('error', () => undefined);
      },
    );
    const deadline = setTimeout(() => req.destroy(new FetchOgError('Upstream timed out', 504)), TIMEOUT_MS);
    req.on('error', (error) => {
      clearTimeout(deadline);
      reject(error instanceof FetchOgError ? error : new FetchOgError('Upstream request failed', 502));
    });
    req.on('close', () => clearTimeout(deadline));
    req.end();
  });

/**
 * Fetches a public web page and returns its Open Graph metadata.
 * Every redirect hop is re-validated and connected to its validated address, so private targets are never requested.
 */
export const fetchOg = async (target: URL): Promise<OgMetadata> => {
  let current = target;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== 'http:' && current.protocol !== 'https:') {
      throw new FetchOgError('Only http(s) URLs are supported', 400);
    }
    const pinned = await resolvePublic(current);
    const response = await getPinned(current, pinned);

    if (response.status >= 300 && response.status < 400 && response.location) {
      current = new URL(response.location, current);
      continue;
    }

    if (response.status < 200 || response.status >= 300) {
      throw new FetchOgError(`Upstream responded ${response.status}`, 502);
    }
    if (!/text\/html|application\/xhtml\+xml/i.test(response.contentType)) {
      throw new FetchOgError('Target is not an HTML page', 415);
    }
    return parseOg(response.body, current.toString());
  }

  throw new FetchOgError('Too many redirects', 508);
};
