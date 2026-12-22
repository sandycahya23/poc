export type IframeEmbed = {
  readonly kind: 'iframe';
  readonly provider: ProviderName;
  readonly src: string;
  readonly height: number;
  readonly aspectRatio?: string;
};

export type LinkEmbed = {
  readonly kind: 'link';
  readonly url: string;
};

export type Embed = IframeEmbed | LinkEmbed;

export type ProviderName = 'YouTube' | 'Vimeo' | 'X' | 'Instagram' | 'TikTok' | 'Spotify';

const ID = /^[A-Za-z0-9_-]+$/;
const DIGITS = /^\d+$/;

const hostOf = (url: URL): string => url.hostname.replace(/^(www\.|m\.|mobile\.)/, '');

const parseUrl = (raw: string): URL | null => {
  try {
    const url = new URL(raw.trim());
    return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
  } catch {
    return null;
  }
};

const youtube = (url: URL): IframeEmbed | null => {
  const host = hostOf(url);
  let id: string | null = null;

  if (host === 'youtu.be') {
    id = url.pathname.slice(1).split('/')[0] ?? null;
  } else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    const segments = url.pathname.split('/').filter(Boolean);
    if (url.pathname === '/watch') id = url.searchParams.get('v');
    else if (['shorts', 'embed', 'live'].includes(segments[0] ?? '')) id = segments[1] ?? null;
  }

  if (!id || !ID.test(id)) return null;
  return {
    kind: 'iframe',
    provider: 'YouTube',
    src: `https://www.youtube-nocookie.com/embed/${id}`,
    height: 315,
    aspectRatio: '16 / 9',
  };
};

const vimeo = (url: URL): IframeEmbed | null => {
  if (hostOf(url) !== 'vimeo.com') return null;
  const id = url.pathname.split('/').filter(Boolean).at(-1) ?? '';
  if (!DIGITS.test(id)) return null;
  return {
    kind: 'iframe',
    provider: 'Vimeo',
    src: `https://player.vimeo.com/video/${id}`,
    height: 315,
    aspectRatio: '16 / 9',
  };
};

const x = (url: URL): IframeEmbed | null => {
  const host = hostOf(url);
  if (host !== 'x.com' && host !== 'twitter.com') return null;
  const match = /^\/[A-Za-z0-9_]+\/status(?:es)?\/(\d+)/.exec(url.pathname);
  const id = match?.[1];
  if (!id) return null;
  return {
    kind: 'iframe',
    provider: 'X',
    src: `https://platform.twitter.com/embed/Tweet.html?id=${id}`,
    height: 520,
  };
};

const instagram = (url: URL): IframeEmbed | null => {
  if (hostOf(url) !== 'instagram.com') return null;
  const match = /^\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/.exec(url.pathname);
  const code = match?.[1];
  if (!code) return null;
  return {
    kind: 'iframe',
    provider: 'Instagram',
    src: `https://www.instagram.com/p/${code}/embed/`,
    height: 640,
  };
};

const tiktok = (url: URL): IframeEmbed | null => {
  if (hostOf(url) !== 'tiktok.com') return null;
  const match = /^\/@[\w.-]+\/video\/(\d+)/.exec(url.pathname);
  const id = match?.[1];
  if (!id) return null;
  return {
    kind: 'iframe',
    provider: 'TikTok',
    src: `https://www.tiktok.com/embed/v2/${id}`,
    height: 740,
  };
};

const spotify = (url: URL): IframeEmbed | null => {
  if (url.hostname !== 'open.spotify.com') return null;
  const match = /^\/(track|album|playlist|episode|show)\/([A-Za-z0-9]+)/.exec(url.pathname);
  if (!match?.[1] || !match[2]) return null;
  return {
    kind: 'iframe',
    provider: 'Spotify',
    src: `https://open.spotify.com/embed/${match[1]}/${match[2]}`,
    // Track and episode embeds are a compact 152px player; collections render a tracklist at 352px.
    height: match[1] === 'track' || match[1] === 'episode' ? 152 : 352,
  };
};

const PROVIDERS: readonly ((url: URL) => IframeEmbed | null)[] = [
  youtube,
  vimeo,
  x,
  instagram,
  tiktok,
  spotify,
];

/**
 * Maps a user-supplied URL to a provider embed when one is known,
 * otherwise to a generic link card (resolved later via Open Graph metadata).
 */
export const resolveEmbed = (raw: string): Embed | null => {
  const url = parseUrl(raw);
  if (!url) return null;

  for (const detect of PROVIDERS) {
    const embed = detect(url);
    if (embed) return embed;
  }
  return { kind: 'link', url: url.toString() };
};

export type GithubRepoRef = { readonly owner: string; readonly repo: string };

const GH_NAME = /^[A-Za-z0-9_.-]+$/;
/** Top-level github.com paths that are not user or organisation accounts. */
const GH_RESERVED = new Set(['orgs', 'settings', 'marketplace', 'topics', 'explore', 'notifications', 'login', 'join', 'sponsors', 'apps', 'features', 'trending', 'collections', 'search', 'about', 'pulls', 'issues', 'new', 'organizations', 'enterprise']);

/** Recognises github.com/<owner>/<repo> (optionally followed by more path). Returns null for other GitHub pages. */
export const parseGithubRepo = (raw: string): GithubRepoRef | null => {
  const url = parseUrl(raw);
  if (!url || hostOf(url) !== 'github.com') return null;
  const [owner, repo] = url.pathname.split('/').filter(Boolean);
  if (!owner || !repo || GH_RESERVED.has(owner) || !GH_NAME.test(owner) || !GH_NAME.test(repo)) return null;
  return { owner, repo: repo.replace(/\.git$/, '') };
};
