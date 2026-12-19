import { UnifiedContest, UnifiedStandingsResponse, UnifiedStandingsRow, processCustomRanks } from './unified';

// Try the current public API first; keep historical contests available on the old host.
const API_ORIGINS = ['https://api.bapsoj.org', 'https://baps.amarbari.net'];
const MAX_PAGES = 100;
const REQUEST_BUDGET_MS = 30_000;

async function fetchJson(url: string, signal: AbortSignal) {
  const response = await fetch(url, { next: { revalidate: 60 }, signal, redirect: 'error' });
  if (!response.ok) throw new Error('BAPS request failed');
  return response.json();
}

async function withProviderFallback<T>(load: (origin: string, signal: AbortSignal) => Promise<T>): Promise<T | null> {
  for (const origin of API_ORIGINS) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), REQUEST_BUDGET_MS);
    try {
      return await load(origin, controller.signal);
    } catch {
      // Retry the entire operation so contest IDs and pages never cross origins.
    } finally {
      clearTimeout(timeout);
    }
  }
  return null;
}

function normalizeContest(contest: any): UnifiedContest {
  if (!contest || !['number', 'string'].includes(typeof contest.id) ||
      typeof contest.slug !== 'string' || typeof contest.title !== 'string') {
    throw new Error('Invalid BAPS contest');
  }
  const durationFromDates = (Date.parse(contest.ends_at) - Date.parse(contest.starts_at)) / 60_000;
  return {
    id: contest.id,
    slug: contest.slug,
    title: contest.title,
    provider: 'baps',
    startsAt: contest.starts_at,
    // Both BAPS APIs express duration in hours, while the shared contract uses minutes.
    durationMinutes: Number.isFinite(durationFromDates) && durationFromDates >= 0
      ? durationFromDates : Number(contest.duration || 0) * 60,
  };
}

function validateResults(data: any) {
  if (!data || !Array.isArray(data.results)) throw new Error('Invalid BAPS page');
}

export async function getBapsContests(): Promise<UnifiedContest[]> {
  return await withProviderFallback(async (origin, signal) => {
    const contests: UnifiedContest[] = [];
    const visited = new Set<string>();
    let next: string | null = `${origin}/api/judge/contests/?offset=0&limit=100`;
    let expectedCount: number | undefined;
    while (next) {
      const url = new URL(next, origin);
      if (url.origin !== origin || url.pathname !== '/api/judge/contests/' || url.username || url.password ||
          visited.has(url.href) || visited.size >= MAX_PAGES) throw new Error('Invalid BAPS pagination');
      visited.add(url.href);
      const data = await fetchJson(url.href, signal);
      validateResults(data);
      if (data.count != null) {
        if (!Number.isSafeInteger(data.count) || data.count < 0 ||
            (expectedCount != null && expectedCount !== data.count)) throw new Error('Invalid BAPS count');
        expectedCount = data.count;
      }
      contests.push(...data.results.map(normalizeContest));
      if (data.next != null && typeof data.next !== 'string') throw new Error('Invalid BAPS next page');
      next = data.next || null;
    }
    if (expectedCount != null && contests.length !== expectedCount) throw new Error('Incomplete BAPS contests');
    return contests;
  }) ?? [];
}

export async function getBapsStandings(slug: string): Promise<UnifiedStandingsResponse | null> {
  if (!/^[a-zA-Z0-9_-]+$/.test(slug)) return null;
  return withProviderFallback(async (origin, signal) => {
    const contestData = await fetchJson(`${origin}/api/judge/contests/${encodeURIComponent(slug)}/`, signal);
    const contest = normalizeContest(contestData);
    const standingsUrl = `${origin}/api/judge/standings/?contest=${encodeURIComponent(contest.id)}&page=`;
    const firstPage = await fetchJson(`${standingsUrl}1`, signal);
    validateResults(firstPage);
    const totalPages = firstPage.total_pages ?? 1;
    if (!Number.isSafeInteger(totalPages) || totalPages < 1 || totalPages > MAX_PAGES) {
      throw new Error('Invalid BAPS page count');
    }
    const allResults = [...firstPage.results];
    const expectedCount = firstPage.total_items;
    if (expectedCount != null && (!Number.isSafeInteger(expectedCount) || expectedCount < 0)) {
      throw new Error('Invalid BAPS standings count');
    }
    for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
      const page = await fetchJson(`${standingsUrl}${pageNumber}`, signal);
      validateResults(page);
      if ((page.total_pages != null && page.total_pages !== totalPages) ||
          (page.total_items != null && page.total_items !== expectedCount) ||
          (page.page != null && page.page !== pageNumber)) throw new Error('Inconsistent BAPS pagination');
      allResults.push(...page.results);
    }
    if (expectedCount != null && allResults.length !== expectedCount) throw new Error('Incomplete BAPS standings');
    if (firstPage.problem_attempts != null && !Array.isArray(firstPage.problem_attempts)) {
      throw new Error('Invalid BAPS problem statistics');
    }
    const problems = (firstPage.problem_attempts || []).map((problem: any) => ({
      label: problem.number_to_alpha,
      title: `Problem ${problem.number_to_alpha}`,
      solvedBy: problem.total_accepted,
      attemptedBy: problem.total_tries,
    }));
    const rows: UnifiedStandingsRow[] = allResults.map((row: any) => ({
      originalRank: row.rank,
      displayRank: row.rank,
      teamName: (row.fullname || row.username || 'Unknown').trim(),
      institution: row.institution || '',
      score: row.problem_total_points || 0,
      penalty: row.total_fine || 0,
      problems: (row.problem_list || []).map((problem: any) => ({
        label: problem.number_to_alpha,
        title: `Problem ${problem.number_to_alpha}`,
        solved: problem.is_solved,
        tries: problem.total_tries,
        penalty: problem.fine || 0,
      })),
    }));
    return { contest, problems, standings: processCustomRanks(rows) };
  });
}
