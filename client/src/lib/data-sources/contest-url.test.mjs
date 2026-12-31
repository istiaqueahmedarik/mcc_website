import assert from 'node:assert/strict';
import test from 'node:test';
import { parseContestUrl } from './contest-url.mjs';

test('current and legacy BAPS URLs preserve slug identity across standings paths and queries', () => {
  for (const host of ['bapsoj.org', 'www.bapsoj.org', 'baps.amarbari.net', 'BAPSOJ.ORG']) {
    for (const suffix of ['', '/', '/standings?page=2#table', '?page=2']) {
      assert.deepEqual(parseContestUrl(`https://${host}/contests/icpc-onsite-2026${suffix}`), {
        provider: 'baps', slug: 'icpc-onsite-2026',
      });
    }
  }
  assert.deepEqual(parseContestUrl(' bapsoj.org/contests/old-slug '), { provider: 'baps', slug: 'old-slug' });
});

test('Toph links remain supported', () => {
  assert.deepEqual(parseContestUrl('https://toph.co/c/synthetic/standings?x=1'), { provider: 'toph', slug: 'synthetic' });
});

test('Progsity links with or without a locale, tab query or trailing path are supported', () => {
  for (const url of [
    'https://www.progsity.io/en/contests/mu-cse-fest-2026-iupc?tab=standings',
    'https://progsity.io/bn/contests/mu-cse-fest-2026-iupc',
    'https://www.progsity.io/contests/mu-cse-fest-2026-iupc/',
    'www.progsity.io/en/contests/mu-cse-fest-2026-iupc/problems/a#top',
    'HTTPS://WWW.PROGSITY.IO/en/contests/mu-cse-fest-2026-iupc',
  ]) {
    assert.deepEqual(parseContestUrl(url), { provider: 'progsity', slug: 'mu-cse-fest-2026-iupc' }, url);
  }
});

test('Progsity lookalikes and non-contest paths are rejected', () => {
  for (const url of [
    'https://progsity.io.evil.invalid/en/contests/test',
    'https://api.progsity.io/v1/contests/test',
    'https://evil.invalid/en/contests/test?next=https://www.progsity.io/en/contests/test',
    'https://www.progsity.io/en/problems/test',
    'https://www.progsity.io/en/contests/',
    'https://www.progsity.io/english/contests/test',
    'https://www.progsity.io/en/contests/%2e%2e',
    'https://www.progsity.io:8443/en/contests/test',
    'https://user@www.progsity.io/en/contests/test',
  ]) assert.equal(parseContestUrl(url), null, url);
});

test('lookalike domains, injected paths, credentials and unsupported schemes are rejected', () => {
  for (const url of [
    'https://bapsoj.org.evil.invalid/contests/test',
    'https://evil.invalid/baps.amarbari.net/contests/test',
    'https://evil.invalid/?next=https://toph.co/c/test',
    'https://bapsoj.org@evil.invalid/contests/test',
    'ftp://bapsoj.org/contests/test',
    'https://bapsoj.org/contests/',
    'https://bapsoj.org:9999/contests/test',
    'https://bapsoj.org/contests/%2e%2e',
  ]) assert.equal(parseContestUrl(url), null, url);
});
