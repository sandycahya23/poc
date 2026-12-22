import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseOg } from './og.js';
import { isPublicAddress } from './ssrf.js';

test('parses Open Graph tags regardless of attribute order and quoting', () => {
  const html = `<html><head>
    <title>Fallback &amp; title</title>
    <meta content="Hello &quot;world&quot;" property="og:title">
    <meta name='twitter:description' content='Desc'>
    <meta property="og:image" content="/img/cover.png">
    <meta property="og:site_name" content="Example">
  </head></html>`;
  const og = parseOg(html, 'https://www.example.com/post/1');
  assert.equal(og.title, 'Hello "world"');
  assert.equal(og.description, 'Desc');
  assert.equal(og.image, 'https://www.example.com/img/cover.png');
  assert.equal(og.siteName, 'Example');
  assert.equal(og.domain, 'example.com');
});

test('falls back to <title> and drops non-http image schemes', () => {
  const html = `<title>Only a title</title><meta property="og:image" content="javascript:alert(1)">`;
  const og = parseOg(html, 'https://example.com/');
  assert.equal(og.title, 'Only a title');
  assert.equal(og.image, null);
});

test('isPublicAddress blocks private, loopback, link-local and mapped addresses', () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.20.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1']) {
    assert.equal(isPublicAddress(ip), false, ip);
  }
  for (const ip of ['93.184.216.34', '8.8.8.8', '2606:4700:4700::1111']) {
    assert.equal(isPublicAddress(ip), true, ip);
  }
  assert.equal(isPublicAddress('not-an-ip'), false);
});
