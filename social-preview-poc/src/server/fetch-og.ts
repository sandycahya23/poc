import { lookup } from 'node:dns/promises';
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

const assertSafeHost = async (url: URL): Promise<void> => {
  const host = url.hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.length === 0 || !addresses.every((entry) => isPublicAddress(entry.address))) {
    throw new FetchOgError('Target resolves to a non-public address', 422);
  }
};

const readCapped = async (response: Response): Promise<string> => {
  if (!response.body) return '';
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (total < MAX_BYTES) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  await reader.cancel().catch(() => undefined);
  return new TextDecoder('utf-8').decode(Buffer.concat(chunks).subarray(0, MAX_BYTES));
};

/**
 * Fetches a public web page and returns its Open Graph metadata.
 * Every redirect hop is re-validated, so private targets are never requested.
 */
export const fetchOg = async (target: URL): Promise<OgMetadata> => {
  let current = target;

  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    if (current.protocol !== 'http:' && current.protocol !== 'https:') {
      throw new FetchOgError('Only http(s) URLs are supported', 400);
    }
    await assertSafeHost(current);

    const response = await fetch(current, {
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
      headers: { 'user-agent': USER_AGENT, accept: 'text/html,application/xhtml+xml' },
    });

    const location = response.headers.get('location');
    if (response.status >= 300 && response.status < 400 && location) {
      current = new URL(location, current);
      continue;
    }

    if (!response.ok) throw new FetchOgError(`Upstream responded ${response.status}`, 502);

    const type = response.headers.get('content-type') ?? '';
    if (!/text\/html|application\/xhtml\+xml/i.test(type)) {
      throw new FetchOgError('Target is not an HTML page', 415);
    }

    return parseOg(await readCapped(response), current.toString());
  }

  throw new FetchOgError('Too many redirects', 508);
};
