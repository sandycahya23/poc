import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { dirname, extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleOgRequest } from './og-handler.js';
import { SECURITY_HEADERS } from './headers.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const PUBLIC_DIR = join(ROOT, 'public');
const PORT = Number(process.env['PORT'] ?? 3000);

const MIME: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
};

const sendJson = (res: ServerResponse, status: number, payload: unknown): void => {
  res.writeHead(status, {
    ...SECURITY_HEADERS,
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
  });
  res.end(JSON.stringify(payload));
};

const serveStatic = async (res: ServerResponse, path: string): Promise<void> => {
  const relative = path === '/' ? 'index.html' : path.slice(1);
  const full = normalize(join(PUBLIC_DIR, relative));
  if (!full.startsWith(PUBLIC_DIR + sep)) return sendJson(res, 404, { error: 'Not found' });
  try {
    const body = await readFile(full);
    res.writeHead(200, {
      ...SECURITY_HEADERS,
      'content-type': MIME[extname(full)] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    });
    res.end(body);
  } catch {
    sendJson(res, 404, { error: 'Not found' });
  }
};

const handler = async (req: IncomingMessage, res: ServerResponse): Promise<void> => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return sendJson(res, 405, { error: 'Method not allowed' });

  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/api/og') {
    const result = await handleOgRequest(url.searchParams.get('url'));
    return sendJson(res, result.status, result.body);
  }
  return serveStatic(res, url.pathname);
};

createServer((req, res) => {
  handler(req, res).catch(() => {
    if (!res.headersSent) sendJson(res, 500, { error: 'Internal error' });
  });
}).listen(PORT, () => {
  console.log(`Social preview POC running at http://localhost:${PORT}`);
});
