import { parseGithubRepo, resolveEmbed, type Embed, type IframeEmbed } from '../shared/providers.js';

type LinkPreview = {
  readonly url: string;
  readonly domain: string;
  readonly title: string | null;
  readonly description: string | null;
  readonly image: string | null;
  readonly siteName: string | null;
};

/**
 * Base for /api/og. GitHub Pages has no server, so the page sets <meta name="og-endpoint"> when a deployment exists.
 * Without it, Pages gets no metadata call at all, while local dev falls back to the same-origin api/og.
 */
const OG_ENDPOINT: string | null =
  document.querySelector<HTMLMetaElement>('meta[name="og-endpoint"]')?.content ||
  (location.hostname.endsWith('github.io') ? null : 'api/og');

/** Grouped by platform. Add a second sample for any platform that has only one. */
const SAMPLES: readonly string[] = [
  'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
  'https://www.youtube.com/watch?v=jNQXAC9IVRw',
  'https://vimeo.com/76979871',
  'https://x.com/jack/status/20',
  'https://www.instagram.com/p/DgqQpN8GCOh/',
  'https://www.tiktok.com/@tiktok/video/7106594312292453675',
  'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC',
  'https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M',
  'https://github.com/vercel/next.js',
  'https://github.com/sandycahya23/poc',
];

const $ = <T extends HTMLElement>(selector: string): T => {
  const el = document.querySelector<T>(selector);
  if (!el) throw new Error(`Missing element: ${selector}`);
  return el;
};

const form = $<HTMLFormElement>('#preview-form');
const input = $<HTMLInputElement>('#url');
const output = $<HTMLElement>('#preview');
const status = $<HTMLElement>('#status');
const samples = $<HTMLElement>('#samples');
const grid = $<HTMLElement>('#grid');
const cards = $<HTMLElement>('#cards');

const el = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

const setStatus = (message: string, tone: 'info' | 'error' = 'info'): void => {
  status.textContent = message;
  status.dataset['tone'] = tone;
};

const renderIframe = (embed: IframeEmbed): HTMLElement => {
  const wrapper = el('figure', 'card embed');
  wrapper.append(el('figcaption', 'badge', embed.provider));

  const frame = el('iframe', 'embed-frame');
  frame.src = embed.src;
  frame.title = `${embed.provider} embed`;
  frame.loading = 'lazy';
  frame.height = String(embed.height);
  frame.allow = 'encrypted-media; picture-in-picture; fullscreen; clipboard-write';
  frame.referrerPolicy = 'strict-origin-when-cross-origin';
  if (embed.aspectRatio) frame.style.aspectRatio = embed.aspectRatio;
  wrapper.append(frame);

  // Fallback when the provider's player is blocked on the viewer's network or by a certificate problem.
  const open = el('a', 'open-original', `Open on ${embed.provider} ↗`);
  open.href = embed.src;
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  wrapper.append(open);
  return wrapper;
};

const renderLinkCard = (url: string, preview: LinkPreview | null): HTMLElement => {
  const link = el('a', 'card link-card');
  link.href = url;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';

  if (preview?.image) {
    const img = el('img', 'link-image');
    img.src = preview.image;
    img.alt = '';
    img.loading = 'lazy';
    img.referrerPolicy = 'no-referrer';
    link.append(img);
  }

  const body = el('div', 'link-body');
  body.append(el('div', 'site', preview?.siteName ?? preview?.domain ?? new URL(url).hostname));
  body.append(el('h3', 'title', preview?.title ?? url));
  if (preview?.description) body.append(el('p', 'description', preview.description));
  link.append(body);
  return link;
};

const renderSkeleton = (): HTMLElement => {
  const skeleton = el('div', 'card link-card skeleton');
  skeleton.setAttribute('aria-busy', 'true');
  skeleton.append(el('div', 'skeleton-block'));
  return skeleton;
};

type GithubRepoJson = {
  readonly full_name: string;
  readonly description: string | null;
  readonly language: string | null;
  readonly stargazers_count: number;
  readonly owner: { readonly avatar_url: string };
};

/** Repository cards come from GitHub's public REST API, which allows browser calls, so they work on Pages without a server. */
const fetchGithubPreview = async (url: string): Promise<LinkPreview | null> => {
  const ref = parseGithubRepo(url);
  if (!ref) return null;
  try {
    const response = await fetch(`https://api.github.com/repos/${ref.owner}/${ref.repo}`, {
      headers: { accept: 'application/vnd.github+json' },
    });
    if (!response.ok) return null;
    const repo = (await response.json()) as GithubRepoJson;
    return {
      url,
      domain: 'github.com',
      title: repo.full_name,
      description: repo.description,
      image: repo.owner.avatar_url,
      siteName: ['GitHub', repo.language, `★ ${repo.stargazers_count}`].filter(Boolean).join(' · '),
    };
  } catch {
    return null;
  }
};

const fetchPreview = async (url: string): Promise<LinkPreview | null> => {
  if (!OG_ENDPOINT) return null;
  try {
    const response = await fetch(`${OG_ENDPOINT}?url=${encodeURIComponent(url)}`);
    if (!response.ok) return null;
    return (await response.json()) as LinkPreview;
  } catch {
    return null;
  }
};

/** Resolves a URL to a link card: GitHub's API first, then the Open Graph endpoint when one is configured. */
const loadLinkPreview = async (url: string): Promise<LinkPreview | null> =>
  (await fetchGithubPreview(url)) ?? (await fetchPreview(url));

const render = async (raw: string): Promise<void> => {
  const embed: Embed | null = resolveEmbed(raw);
  if (!embed) {
    output.replaceChildren();
    setStatus('Enter a valid http(s) URL.', 'error');
    return;
  }

  if (embed.kind === 'iframe') {
    output.replaceChildren(renderIframe(embed));
    setStatus(`Rendered ${embed.provider} embed.`);
    return;
  }

  output.replaceChildren(renderSkeleton());
  setStatus('Fetching link metadata…');
  const preview = await loadLinkPreview(embed.url);
  output.replaceChildren(renderLinkCard(embed.url, preview));
  setStatus(preview ? 'Rendered link card.' : 'Metadata unavailable; showing plain link card.');
};

/** Fills the grid with every sample embed, and the card section with a link card for each sample. */
const renderBoards = (): void => {
  for (const sample of SAMPLES) {
    const embed = resolveEmbed(sample);
    if (embed?.kind === 'iframe') grid.append(renderIframe(embed));
  }

  for (const sample of SAMPLES) {
    const placeholder = renderSkeleton();
    cards.append(placeholder);
    void loadLinkPreview(sample).then((preview) => placeholder.replaceWith(renderLinkCard(sample, preview)));
  }
};

const setQuery = (value: string | null): void => {
  const url = new URL(window.location.href);
  if (value) url.searchParams.set('url', value);
  else url.searchParams.delete('url');
  history.replaceState(null, '', url);
};

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = input.value.trim();
  setQuery(value || null);
  void render(value);
});

for (const sample of SAMPLES) {
  const button = el('button', 'chip', new URL(sample).hostname.replace(/^www\./, ''));
  button.type = 'button';
  button.addEventListener('click', () => {
    input.value = sample;
    setQuery(sample);
    void render(sample);
  });
  samples.append(button);
}

renderBoards();

const initial = new URLSearchParams(window.location.search).get('url');
if (initial) {
  input.value = initial;
  void render(initial);
}
