import type { ContestProvider } from './unified';

interface ProviderInfo {
  /** Name used in sentences, e.g. "view the original standings on Toph". */
  name: string;
  /** Short uppercase label used on badges and column headers. */
  badge: string;
  standingsUrl: (slug: string) => string;
}

const PROVIDERS: Record<ContestProvider, ProviderInfo> = {
  baps: {
    name: 'BAPS OJ',
    badge: 'BAPS OJ',
    standingsUrl: slug => `https://bapsoj.org/contests/${encodeURIComponent(slug)}`,
  },
  toph: {
    name: 'Toph',
    badge: 'TOPH OJ',
    standingsUrl: slug => `https://toph.co/c/${encodeURIComponent(slug)}/standings`,
  },
  progsity: {
    name: 'Progsity',
    badge: 'PROGSITY',
    standingsUrl: slug => `https://www.progsity.io/en/contests/${encodeURIComponent(slug)}?tab=standings`,
  },
};

function info(provider: string): ProviderInfo | undefined {
  return Object.prototype.hasOwnProperty.call(PROVIDERS, provider)
    ? PROVIDERS[provider as ContestProvider]
    : undefined;
}

export function providerName(provider: string): string {
  return info(provider)?.name ?? provider;
}

export function providerBadge(provider: string): string {
  return info(provider)?.badge ?? `${provider.toUpperCase()} OJ`;
}

export function providerStandingsUrl(provider: string, slug: string): string | null {
  return info(provider)?.standingsUrl(slug) ?? null;
}
