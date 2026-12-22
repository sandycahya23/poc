import { FetchOgError, fetchOg } from './fetch-og.js';
import type { OgMetadata } from './og.js';

const CACHE_TTL_MS = 10 * 60_000;
const CACHE_MAX = 200;

type CacheEntry = { readonly expires: number; readonly value: OgMetadata };
const cache = new Map<string, CacheEntry>();

const cacheGet = (key: string): OgMetadata | null => {
  const hit = cache.get(key);
  if (!hit) return null;
  if (hit.expires < Date.now()) {
    cache.delete(key);
    return null;
  }
  return hit.value;
};

const cacheSet = (key: string, value: OgMetadata): void => {
  if (cache.size >= CACHE_MAX) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { expires: Date.now() + CACHE_TTL_MS, value });
};

export type OgResult = { readonly status: number; readonly body: unknown };

/** Framework-agnostic `/api/og` logic, shared by the local server and the Vercel function. */
export const handleOgRequest = async (rawTarget: string | null): Promise<OgResult> => {
  if (!rawTarget) return { status: 400, body: { error: 'Missing url parameter' } };

  let target: URL;
  try {
    target = new URL(rawTarget);
  } catch {
    return { status: 400, body: { error: 'Invalid URL' } };
  }

  const key = target.toString();
  const cached = cacheGet(key);
  if (cached) return { status: 200, body: cached };

  try {
    const og = await fetchOg(target);
    cacheSet(key, og);
    return { status: 200, body: og };
  } catch (error) {
    if (error instanceof FetchOgError) return { status: error.status, body: { error: error.message } };
    return { status: 502, body: { error: 'Could not fetch the page' } };
  }
};
