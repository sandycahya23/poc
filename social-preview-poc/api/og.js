// Vercel Node function: GET /api/og?url=<target>. Logic lives in dist/server/og-handler.js (built by `pnpm build`).
import { handleOgRequest } from '../dist/server/og-handler.js';
import { SECURITY_HEADERS } from '../dist/server/headers.js';

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405;
    res.setHeader('allow', 'GET, HEAD');
    return res.end();
  }
  const url = new URL(req.url, 'http://localhost');
  const result = await handleOgRequest(url.searchParams.get('url'));
  res.statusCode = result.status;
  for (const [name, value] of Object.entries(SECURITY_HEADERS)) res.setHeader(name, value);
  res.setHeader('content-type', 'application/json; charset=utf-8');
  // Public, credential-free metadata; lets the GitHub Pages site call this function.
  res.setHeader('access-control-allow-origin', '*');
  res.setHeader('cache-control', result.status === 200 ? 'public, s-maxage=600' : 'no-store');
  res.end(JSON.stringify(result.body));
}
