const PROVIDER_HOSTS = {
  baps: ['bapsoj.org', 'www.bapsoj.org', 'baps.amarbari.net'],
  toph: ['toph.co', 'www.toph.co'],
  progsity: ['progsity.io', 'www.progsity.io'],
};

const CONTEST_PATHS = {
  baps: /^\/contests\/([a-zA-Z0-9_-]+)(?:\/.*)?$/,
  toph: /^\/c\/([a-zA-Z0-9_-]+)(?:\/.*)?$/,
  // Progsity pages may start with a locale such as /en or /bn.
  progsity: /^\/(?:[a-z]{2}(?:-[a-zA-Z]{2})?\/)?contests\/([a-zA-Z0-9_-]{1,100})(?:\/.*)?$/,
};

/** Parse public contest links without accepting lookalike domains or query text as a slug. */
export function parseContestUrl(value) {
  try {
    const input = value.trim();
    const url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(input) ? input : `https://${input}`);
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.port) return null;
    const host = url.hostname.toLowerCase();
    const provider = Object.keys(PROVIDER_HOSTS).find(key => PROVIDER_HOSTS[key].includes(host));
    if (!provider) return null;
    const match = url.pathname.match(CONTEST_PATHS[provider]);
    return match ? { provider, slug: match[1] } : null;
  } catch {
    return null;
  }
}
