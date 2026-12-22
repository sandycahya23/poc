// Builds the static site for GitHub Pages into site/. The /api/og function is not included,
// so link cards fall back to a plain link when metadata is unavailable.
import { cp, rm, writeFile } from 'node:fs/promises';

await rm('site', { recursive: true, force: true });
await cp('public/index.html', 'site/index.html');
await cp('public/styles.css', 'site/styles.css');
await cp('dist/client', 'site/dist/client', { recursive: true });
await cp('dist/shared', 'site/dist/shared', { recursive: true, filter: (src) => !src.endsWith('.test.js') });
await writeFile('site/.nojekyll', '');
