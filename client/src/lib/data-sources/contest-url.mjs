/** Parse public contest links without accepting lookalike domains or query text as a slug. */
export function parseContestUrl(value) {
  try {
    const input = value.trim();
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    const isBaps = ['bapsoj.org', 'www.bapsoj.org', 'baps.amarbari.net'].includes(host);
    const isToph = ['toph.co', 'www.toph.co'].includes(host);
    const match = url.pathname.match(isBaps
      ? /^\/contests\/([a-zA-Z0-9_-]+)(?:\/.*)?$/
      : /^\/c\/([a-zA-Z0-9_-]+)(?:\/.*)?$/);
    if (!match || (!isBaps && !isToph)) return null;
    return { provider: isBaps ? 'baps' : 'toph', slug: match[1] };
  } catch {
    return null;
  }
}
