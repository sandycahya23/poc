# Social preview POC

Paste a URL and the page renders:

- **Embeds** for YouTube, Vimeo, X/Twitter, Instagram, TikTok and Spotify (official iframe endpoints).
- **Link card** for any other `http(s)` page, built from Open Graph / Twitter Card metadata fetched server-side.

## Run

```bash
pnpm install
pnpm start        # builds, then serves on http://localhost:3000 (override with PORT=)
pnpm test         # builds, then runs node:test suites
```

Shareable links: `http://localhost:3000/?url=<encoded URL>`.

## Layout

- `src/shared/providers.ts` – URL → embed resolution (pure, tested).
- `src/server/og.ts` – Open Graph parser.
- `src/server/fetch-og.ts` – bounded fetch (5 s timeout, 1 MB cap, manual redirects, re-validated per hop).
- `src/server/ssrf.ts` – blocks loopback, private, link-local and reserved targets.
- `src/server/main.ts` – HTTP server, `/api/og` (10 min in-memory cache), CSP restricting frames to the provider allow-list.
- `src/client/app.ts` – renders embeds / link cards without `innerHTML` on untrusted strings.
- `public/` – static page and styles.

## Known limits (POC)

- Embeds need the browser to reach the provider's domains; blocked networks show empty frames.
- SSRF check resolves DNS once per hop; a DNS-rebinding race is not fully closed. Add egress filtering for production.
- Cache is in-process and unbounded per entry size; use Redis or similar if scaled out.
- Some sites block iframes or lack OG tags; the page falls back to a plain link card.
