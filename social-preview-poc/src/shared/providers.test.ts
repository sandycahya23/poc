import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGithubRepo, resolveEmbed } from './providers.js';

const srcOf = (url: string): string | null => {
  const embed = resolveEmbed(url);
  return embed?.kind === 'iframe' ? embed.src : null;
};

test('YouTube watch, short and youtu.be URLs resolve to the same embed', () => {
  const expected = 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ';
  for (const url of [
    'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s',
    'https://youtu.be/dQw4w9WgXcQ',
    'https://m.youtube.com/shorts/dQw4w9WgXcQ',
  ]) {
    assert.equal(srcOf(url), expected, url);
  }
});

test('X and Twitter status URLs resolve to the tweet embed', () => {
  assert.equal(srcOf('https://x.com/jack/status/20'), 'https://platform.twitter.com/embed/Tweet.html?id=20');
  assert.equal(srcOf('https://twitter.com/jack/statuses/20'), 'https://platform.twitter.com/embed/Tweet.html?id=20');
});

test('Instagram, TikTok, Spotify and Vimeo resolve to their embed endpoints', () => {
  assert.equal(srcOf('https://www.instagram.com/reel/AbC_123-x/'), 'https://www.instagram.com/p/AbC_123-x/embed/');
  assert.equal(
    srcOf('https://www.tiktok.com/@some.user/video/7234567890123456789'),
    'https://www.tiktok.com/embed/v2/7234567890123456789',
  );
  assert.equal(
    srcOf('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc'),
    'https://open.spotify.com/embed/track/4uLU6hMCjMI75M1A2tKUQC',
  );
  assert.equal(srcOf('https://vimeo.com/76979871'), 'https://player.vimeo.com/video/76979871');
});

test('unknown http(s) URLs fall back to a link card', () => {
  assert.deepEqual(resolveEmbed('https://example.com/blog/post'), {
    kind: 'link',
    url: 'https://example.com/blog/post',
  });
});

test('rejects non-web schemes, malformed input and unsafe IDs', () => {
  assert.equal(resolveEmbed('javascript:alert(1)'), null);
  assert.equal(resolveEmbed('ftp://example.com/file'), null);
  assert.equal(resolveEmbed('not a url'), null);
  assert.equal(srcOf('https://www.youtube.com/watch?v=abc"><script>'), null);
  assert.equal(srcOf('https://x.com/jack/status/abc'), null);
});

test('parseGithubRepo accepts repository URLs and rejects other GitHub pages', () => {
  assert.deepEqual(parseGithubRepo('https://github.com/vercel/next.js'), { owner: 'vercel', repo: 'next.js' });
  assert.deepEqual(parseGithubRepo('https://www.github.com/owner/repo/tree/main'), { owner: 'owner', repo: 'repo' });
  assert.equal(parseGithubRepo('https://github.com/vercel'), null);
  assert.equal(parseGithubRepo('https://github.com/orgs/vercel/people'), null);
  assert.equal(parseGithubRepo('https://gist.github.com/a/b'), null);
  assert.equal(parseGithubRepo('https://example.com/vercel/next.js'), null);
});

test('Spotify track and episode embeds use the compact height, collections the tall one', () => {
  const height = (url: string) => {
    const embed = resolveEmbed(url);
    return embed?.kind === 'iframe' ? embed.height : null;
  };
  assert.equal(height('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'), 152);
  assert.equal(height('https://open.spotify.com/episode/4uLU6hMCjMI75M1A2tKUQC'), 152);
  assert.equal(height('https://open.spotify.com/album/4uLU6hMCjMI75M1A2tKUQC'), 352);
  assert.equal(height('https://open.spotify.com/playlist/4uLU6hMCjMI75M1A2tKUQC'), 352);
});
