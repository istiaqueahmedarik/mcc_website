import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { getBapsContests, getBapsStandings } from './baps';

const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });
const primary = 'https://api.bapsoj.org';
const legacy = 'https://baps.amarbari.net';
const contest = {
  id: 65, slug: 'synthetic-contest', title: 'Synthetic Contest',
  starts_at: '2026-12-19T10:25:00+06:00', ends_at: '2026-12-19T15:25:00+06:00', duration: 5,
  problem_set: [{ problem_order_character: 'A', title: 'Synthetic Problem' }],
};
function row(rank: number) {
  return { id: rank, rank, fullname: `Team ${rank}`, institution: `University ${rank}`,
    problem_total_points: 1, total_fine: 32,
    problem_list: [{ number_to_alpha: 'A', is_solved: true, total_tries: 2, fine: 32 }] };
}
function page(rank: number, totalPages = 2) {
  return { page: rank, total_pages: totalPages, total_items: totalPages, results: [row(rank)],
    problem_attempts: [{ number_to_alpha: 'A', total_accepted: 2, total_tries: 3 }] };
}
function stubFetch(handler: (url: URL) => Response) {
  const requests: string[] = [];
  globalThis.fetch = (async (input: any) => {
    const url = new URL(String(input)); requests.push(url.href); return handler(url);
  }) as typeof fetch;
  return requests;
}

test('new BAPS API fetches all standings pages with existing score/rank contract', async () => {
  const requests = stubFetch(url => {
    assert.equal(url.origin, primary);
    if (url.pathname.includes('/contests/')) return Response.json(contest);
    return Response.json(page(Number(url.searchParams.get('page'))));
  });
  const result = await getBapsStandings(contest.slug);
  assert.ok(result);
  assert.equal(result.contest.durationMinutes, 300);
  assert.equal(result.standings.length, 2);
  assert.equal(result.standings[1].originalRank, 2);
  assert.equal(result.standings[0].score, 1);
  assert.equal(result.standings[0].penalty, 32);
  assert.equal(result.standings[0].problems[0].tries, 2);
  assert.equal(result.problems.length, 1);
  assert.equal(requests.length, 3);
});

test('new contest list converts hours and fetches every offset page', async () => {
  const requests = stubFetch(url => {
    assert.equal(url.origin, primary);
    return Response.json(url.searchParams.has('offset') && url.searchParams.get('offset') === '100'
      ? { count: 2, next: null, results: [{ ...contest, id: 66, slug: 'second' }] }
      : { count: 2, next: `${primary}/api/judge/contests/?offset=100&limit=100`, results: [contest] });
  });
  const result = await getBapsContests();
  assert.equal(result.length, 2);
  assert.equal(result[0].durationMinutes, 300);
  assert.equal(requests.length, 2);
});

test('valid empty new list does not fall back to the legacy provider', async () => {
  const requests = stubFetch(url => { assert.equal(url.origin, primary); return Response.json({ results: [], next: null, count: 0 }); });
  assert.deepEqual(await getBapsContests(), []);
  assert.equal(requests.length, 1);
  assert.equal(new URL(requests[0]).origin, primary);
});

test('legacy-only contest fallback keeps all pages on the legacy origin and its own contest ID', async () => {
  const requests = stubFetch(url => {
    if (url.origin === primary) return new Response('', { status: 404 });
    if (url.pathname.includes('/contests/')) return Response.json({ ...contest, id: 9 });
    assert.equal(url.searchParams.get('contest'), '9');
    return Response.json(page(Number(url.searchParams.get('page'))));
  });
  const result = await getBapsStandings(contest.slug);
  assert.ok(result);
  assert.equal(result.contest.id, 9);
  assert.equal(result.standings.length, 2);
  assert.equal(requests.filter(url => url.startsWith(legacy)).length, 3);
});

test('failed or malformed late standings pages never return a partial snapshot', async () => {
  for (const badPage of [new Response('', { status: 503 }), Response.json({ results: null }), Response.json({ ...page(2), total_items: 3 })]) {
    stubFetch(url => {
      if (url.origin === legacy) return new Response('', { status: 404 });
      if (url.pathname.includes('/contests/')) return Response.json(contest);
      return url.searchParams.get('page') === '1' ? Response.json(page(1)) : badPage;
    });
    assert.equal(await getBapsStandings(contest.slug), null);
  }
});

test('unbounded pagination and foreign contest-list next URLs fail closed', async () => {
  for (const next of ['https://untrusted.invalid/api/judge/contests/?offset=100', `${primary}/api/private/`]) {
    stubFetch(url => url.origin === legacy ? new Response('', { status: 404 }) : Response.json({ results: [contest], next }));
    assert.deepEqual(await getBapsContests(), []);
  }
  stubFetch(url => url.origin === legacy ? new Response('', { status: 404 }) : Response.json(url.pathname.includes('/contests/') ? contest : page(1, 1000000)));
  assert.equal(await getBapsStandings(contest.slug), null);
});

test('legacy contest list remains available when the current API does not serve it', async () => {
  const requests = stubFetch(url => url.origin === primary ? new Response('', { status: 503 })
    : Response.json({ count: 1, next: null, results: [{ ...contest, ends_at: undefined }] }));
  const result = await getBapsContests();
  assert.equal(result.length, 1);
  assert.equal(result[0].durationMinutes, 300);
  assert.deepEqual(requests.map(url => new URL(url).origin), [primary, legacy]);
});

test('failed second list page cannot publish a partial list', async () => {
  const requests = stubFetch(url => {
    if (url.origin === legacy || url.searchParams.get('offset') === '100') return new Response('', { status: 503 });
    return Response.json({ count: 2, results: [contest], next: `${primary}/api/judge/contests/?offset=100&limit=100` });
  });
  assert.deepEqual(await getBapsContests(), []);
  assert.equal(requests.length, 3);
});

test('institution grouping and MIST exclusions preserve custom ranks after all pages load', async () => {
  const rows = [row(1), { ...row(2), institution: 'University 1' },
    { ...row(3), fullname: 'MIST_Synthetic', institution: 'MIST' }, row(4)];
  stubFetch(url => url.pathname.includes('/contests/') ? Response.json(contest)
    : Response.json({ total_pages: 1, total_items: 4, results: rows, problem_attempts: [] }));
  const result = await getBapsStandings(contest.slug);
  assert.ok(result);
  assert.deepEqual(result.standings.map(row => row.displayRank), [1, '-', 2]);
  assert.equal(result.standings[0].skippedTeams?.[0].teamName, 'Team 2');
  assert.equal(result.standings[2].originalRank, 4);
});
