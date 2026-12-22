// Copies the compiled browser modules into public/dist so static hosting serves them.
import { cp, rm } from 'node:fs/promises';

await rm('public/dist', { recursive: true, force: true });
await cp('dist/client', 'public/dist/client', { recursive: true });
await cp('dist/shared', 'public/dist/shared', { recursive: true });
