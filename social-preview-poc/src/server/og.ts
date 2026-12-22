export type OgMetadata = {
  readonly url: string;
  readonly domain: string;
  readonly title: string | null;
  readonly description: string | null;
  readonly image: string | null;
  readonly siteName: string | null;
};

const ENTITIES: Readonly<Record<string, string>> = {
  amp: '&',
  quot: '"',
  apos: "'",
  lt: '<',
  gt: '>',
  nbsp: ' ',
};

const decodeEntities = (value: string): string =>
  value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (match, code: string) => {
    if (code.startsWith('#x') || code.startsWith('#X')) {
      return String.fromCodePoint(Number.parseInt(code.slice(2), 16));
    }
    if (code.startsWith('#')) return String.fromCodePoint(Number.parseInt(code.slice(1), 10));
    return ENTITIES[code.toLowerCase()] ?? match;
  });

const ATTR = /([a-zA-Z:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;

const attributesOf = (tag: string): Record<string, string> => {
  const attrs: Record<string, string> = {};
  for (const match of tag.matchAll(ATTR)) {
    const name = match[1]?.toLowerCase();
    const value = match[2] ?? match[3] ?? match[4] ?? '';
    if (name && !(name in attrs)) attrs[name] = decodeEntities(value);
  }
  return attrs;
};

/** Collects the first value for each <meta property|name> in the document head. */
const collectMeta = (html: string): Map<string, string> => {
  const head = html.slice(0, 200_000);
  const meta = new Map<string, string>();
  for (const tag of head.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributesOf(tag[0]);
    const key = (attrs['property'] ?? attrs['name'] ?? '').toLowerCase();
    const content = attrs['content'];
    if (key && content !== undefined && !meta.has(key)) meta.set(key, content.trim());
  }
  return meta;
};

const pick = (meta: Map<string, string>, ...keys: string[]): string | null => {
  for (const key of keys) {
    const value = meta.get(key);
    if (value) return value;
  }
  return null;
};

/** Extracts Open Graph / Twitter card metadata. Relative image URLs resolve against `pageUrl`. */
export const parseOg = (html: string, pageUrl: string): OgMetadata => {
  const meta = collectMeta(html);
  const titleTag = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html.slice(0, 200_000))?.[1];

  const rawImage = pick(meta, 'og:image:secure_url', 'og:image', 'twitter:image', 'twitter:image:src');
  let image: string | null = null;
  if (rawImage) {
    try {
      const resolved = new URL(rawImage, pageUrl);
      image = resolved.protocol === 'https:' || resolved.protocol === 'http:' ? resolved.toString() : null;
    } catch {
      image = null;
    }
  }

  const url = new URL(pageUrl);
  return {
    url: pageUrl,
    domain: url.hostname.replace(/^www\./, ''),
    title: pick(meta, 'og:title', 'twitter:title') ?? (titleTag ? decodeEntities(titleTag.trim()) : null),
    description: pick(meta, 'og:description', 'twitter:description', 'description'),
    image,
    siteName: pick(meta, 'og:site_name'),
  };
};
