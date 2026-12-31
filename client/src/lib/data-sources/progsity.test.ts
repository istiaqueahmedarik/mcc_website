import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { fetchProgsityStandings, ProgsityError } from './progsity';

// Synthetic fixtures shaped like the public Progsity API captured for issue #112.
const originalFetch = globalThis.fetch;
afterEach(() => { globalThis.fetch = originalFetch; });

const ORIGIN = 'https://api.progsity.io';
const SLUG = 'synthetic-iupc';
const LETTERS = ['A', 'B', 'C'];

function meta(overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    data: {
      contest: {
        _id: 'contest-1', slug: SLUG, title_en: 'Synthetic IUPC', visibility: 'public',
        participation: 'team', scoringFormat: 'icpc',
        startAt: '2026-12-05T03:30:00.000Z', endAt: '2026-12-05T08:30:00.000Z',
        problems: LETTERS.map(letter => ({ letter, title_en: `Problem title ${letter}` })),
        ...overrides,
      },
    },
  };
}

type Cell = { letter: string; solved: boolean; attempts: number; solvedAtMinute?: number | null; penaltyMinutes?: number | null; pending?: number; firstSolve?: boolean };

function row(rank: number, entryId: string, cells: Cell[], extra: Record<string, unknown> = {}) {
  const solved = cells.filter(cell => cell.solved);
  return {
    rank, entryId, entryType: 'team', name: `Team ${entryId}`,
    solved: solved.length,
    penaltyMinutes: solved.reduce((sum, cell) => sum + (cell.penaltyMinutes ?? 0), 0),
    pending: 0,
    identity: { institution: `University ${entryId}`, members: ['Private Member'] },
    members: [{ name: 'Private Member' }],
    cells: LETTERS.map(letter => {
      const cell = cells.find(c => c.letter === letter);
      return cell
        ? { solvedAtMinute: null, penaltyMinutes: null, pending: 0, firstSolve: false, score: 0, maxScore: 0, ...cell }
        : { letter, solved: false, attempts: 0, solvedAtMinute: null, penaltyMinutes: null, pending: 0, firstSolve: false, score: 0, maxScore: 0 };
    }),
    ...extra,
  };
}

// The captured board's solved cell: 3 attempts, solved at minute 138, 178 penalty minutes.
const ROWS = [
  row(1, 'e1', [{ letter: 'A', solved: true, attempts: 3, solvedAtMinute: 138, penaltyMinutes: 178, firstSolve: true },
    { letter: 'B', solved: true, attempts: 1, solvedAtMinute: 20, penaltyMinutes: 20 }]),
  row(2, 'e2', [{ letter: 'A', solved: true, attempts: 1, solvedAtMinute: 50, penaltyMinutes: 50 },
    { letter: 'C', solved: false, attempts: 2 }]),
  row(3, 'e3', [{ letter: 'B', solved: false, attempts: 1 }]),
  row(3, 'e4', []),
];

function standings(page: number, rows: unknown[], overrides: Record<string, unknown> = {}) {
  return {
    success: true,
    data: {
      contest: { slug: SLUG, title_en: 'Synthetic IUPC' },
      frozen: false, total: ROWS.length, page, limit: 2, totalPages: 2,
      problems: LETTERS.map(letter => ({ letter, solvedCount: 1, attemptedCount: 2, pendingCount: 0 })),
      rows,
      ...overrides,
    },
  };
}

function stub(handler: (url: URL, call: number) => Response | Promise<Response>) {
  const requests: string[] = [];
  globalThis.fetch = (async (input: any, init?: RequestInit) => {
    const url = new URL(String(input));
    requests.push(url.pathname + url.search);
    assert.equal(url.origin, ORIGIN);
    assert.equal(init?.redirect, 'error');
    const headers = new Headers(init?.headers);
    assert.equal(headers.get('authorization'), null);
    assert.equal(headers.get('cookie'), null);
    return handler(url, requests.length);
  }) as typeof fetch;
  return requests;
}

function board(pages: Record<number, unknown>, metaBody: unknown = meta()) {
  return stub(url => {
    if (url.pathname === `/v1/contests/${SLUG}`) return Response.json(metaBody);
    if (url.pathname === `/v1/contests/${SLUG}/standings`) {
      assert.equal(url.searchParams.get('view'), 'auto');
      const body = pages[Number(url.searchParams.get('page'))];
      return body ? Response.json(body) : new Response('missing', { status: 500 });
    }
    return new Response('not found', { status: 404 });
  });
}

async function rejectsWith(code: string, run: () => Promise<unknown>) {
  await assert.rejects(run, (error: unknown) => {
    assert.ok(error instanceof ProgsityError, String(error));
    assert.equal(error.code, code);
    return true;
  });
}

test('loads every standings page and maps contest, rows, cells and problem titles', async () => {
  const requests = board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(2, ROWS.slice(2)) });
  const result = await fetchProgsityStandings(SLUG);

  assert.deepEqual(requests, [
    `/v1/contests/${SLUG}`,
    `/v1/contests/${SLUG}/standings?view=auto&page=1`,
    `/v1/contests/${SLUG}/standings?view=auto&page=2`,
  ]);
  assert.deepEqual(result.contest, {
    id: 'contest-1', slug: SLUG, title: 'Synthetic IUPC', provider: 'progsity',
    startsAt: '2026-12-05T03:30:00.000Z', durationMinutes: 300,
  });
  assert.equal(result.frozen, false);
  assert.equal(result.inProgress, false);
  assert.deepEqual(result.problems.map(p => [p.label, p.title, p.solvedBy, p.attemptedBy]), [
    ['A', 'Problem title A', 1, 2], ['B', 'Problem title B', 1, 2], ['C', 'Problem title C', 1, 2],
  ]);

  const first = result.standings[0];
  assert.equal(first.teamName, 'Team e1');
  assert.equal(first.institution, 'University e1');
  assert.equal(first.score, 2);
  assert.equal(first.penalty, 198);
  assert.equal(first.originalRank, 1);
  assert.equal(first.displayRank, 1);
  // Attempts include the accepted run; cell penalty already includes the solve minute.
  assert.deepEqual(first.problems[0], {
    label: 'A', title: 'Problem title A', solved: true, tries: 3, penalty: 178, firstSolved: true, solvedAtMinute: 138,
  });
  assert.deepEqual(result.standings[1].problems[2], {
    label: 'C', title: 'Problem title C', solved: false, tries: 2, penalty: 0, firstSolved: false,
  });
  // Tied source ranks are preserved, and member names are not stored.
  assert.deepEqual(result.standings.map(r => r.originalRank), [1, 2, 3, 3]);
  assert.ok(!JSON.stringify(result).includes('Private Member'));
});

test('MIST and same-university teams follow the existing custom ranking after all pages load', async () => {
  const mist = row(1, 'm1', [{ letter: 'A', solved: true, attempts: 1, solvedAtMinute: 10, penaltyMinutes: 10 }], {
    identity: { institution: 'Military Institute of Science and Technology' },
  });
  const uniA = row(2, 'a1', [{ letter: 'A', solved: true, attempts: 1, solvedAtMinute: 20, penaltyMinutes: 20 }], {
    identity: { institution: 'University A' },
  });
  const uniA2 = row(3, 'a2', [], { identity: { institution: 'University A' } });
  const uniB = row(4, 'b1', [], { identity: { institution: 'University B' } });
  board({ 1: standings(1, [mist, uniA]), 2: standings(2, [uniA2, uniB]) });

  const result = await fetchProgsityStandings(SLUG);
  assert.deepEqual(result.standings.map(r => [r.teamName, r.displayRank]), [
    ['Team m1', '-'], ['Team a1', 1], ['Team b1', 2],
  ]);
  assert.deepEqual(result.standings[1].skippedTeams?.map(r => r.teamName), ['Team a2']);
});

test('identical duplicates are dropped, but a board that moved between pages is rejected', async () => {
  board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(2, [ROWS[1], ROWS[2]]) });
  await rejectsWith('incomplete', () => fetchProgsityStandings(SLUG));

  const moved = { ...ROWS[1], rank: 3 };
  board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(2, [moved, ROWS[3]]) });
  await rejectsWith('incomplete', () => fetchProgsityStandings(SLUG));

  const single = standings(1, ROWS.slice(0, 2), { total: 2, totalPages: 1 });
  (single.data.rows as unknown[]).push(ROWS[0]);
  (single.data as any).limit = 3;
  board({ 1: single });
  const result = await fetchProgsityStandings(SLUG);
  assert.equal(result.standings.length, 2);
});

test('pages that disagree on totals or freeze state are rejected', async () => {
  board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(2, ROWS.slice(2), { total: 5, totalPages: 3 }) });
  await rejectsWith('incomplete', () => fetchProgsityStandings(SLUG));

  board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(2, ROWS.slice(2), { frozen: true }) });
  await rejectsWith('incomplete', () => fetchProgsityStandings(SLUG));

  board({ 1: standings(1, ROWS.slice(0, 2)), 2: standings(3, ROWS.slice(2)) });
  await rejectsWith('malformed', () => fetchProgsityStandings(SLUG));
});

test('frozen boards keep pending cells and report the frozen and running state', async () => {
  const pendingRow = row(1, 'p1', [{ letter: 'A', solved: false, attempts: 1, pending: 2 }]);
  board({ 1: standings(1, [pendingRow], { total: 1, totalPages: 1, frozen: true }) },
    meta({ endAt: '2999-01-01T00:00:00.000Z' }));
  const result = await fetchProgsityStandings(SLUG);
  assert.equal(result.frozen, true);
  assert.equal(result.inProgress, true);
  assert.deepEqual(result.standings[0].problems[0], {
    label: 'A', title: 'Problem title A', solved: false, tries: 1, penalty: 0, firstSolved: false, pending: 2,
  });
});

test('an empty board is reported instead of returned', async () => {
  board({ 1: standings(1, [], { total: 0, totalPages: 0 }) });
  await rejectsWith('empty', () => fetchProgsityStandings(SLUG));
});

test('unsupported contests are refused before standings are requested', async () => {
  for (const overrides of [{ visibility: 'private' }, { participation: 'individual' }, { scoringFormat: 'ioi' }]) {
    const requests = board({}, meta(overrides));
    await rejectsWith('unsupported', () => fetchProgsityStandings(SLUG));
    assert.equal(requests.length, 1);
  }
});

test('a failure on page 2 rejects the whole board', async () => {
  board({ 1: standings(1, ROWS.slice(0, 2)) });
  await rejectsWith('unavailable', () => fetchProgsityStandings(SLUG));
});

test('a missing contest, network failure and malformed data have distinct errors', async () => {
  stub(() => new Response('{}', { status: 404 }));
  await rejectsWith('not_found', () => fetchProgsityStandings(SLUG));

  stub(() => { throw new TypeError('network down'); });
  await rejectsWith('unavailable', () => fetchProgsityStandings(SLUG));

  stub(() => new Response('<html>', { status: 200 }));
  await rejectsWith('malformed', () => fetchProgsityStandings(SLUG));

  const badCell = row(1, 'x1', []);
  (badCell.cells[0] as any).letter = 'Z';
  board({ 1: standings(1, [badCell], { total: 1, totalPages: 1 }) });
  await rejectsWith('malformed', () => fetchProgsityStandings(SLUG));

  const wrongSolved = { ...row(1, 'x2', []), solved: 1 };
  board({ 1: standings(1, [wrongSolved], { total: 1, totalPages: 1 }) });
  await rejectsWith('malformed', () => fetchProgsityStandings(SLUG));

  board({}, meta({ slug: 'another-contest' }));
  await rejectsWith('malformed', () => fetchProgsityStandings(SLUG));
});

test('a rate limit is retried once, then reported', async () => {
  let limited = true;
  stub(url => {
    if (url.pathname.endsWith('/standings') && limited) {
      limited = false;
      return new Response('slow down', { status: 429, headers: { 'retry-after': '0' } });
    }
    if (url.pathname.endsWith('/standings')) return Response.json(standings(1, ROWS.slice(0, 2), { total: 2, totalPages: 1 }));
    return Response.json(meta());
  });
  const result = await fetchProgsityStandings(SLUG);
  assert.equal(result.standings.length, 2);

  stub(() => new Response('slow down', { status: 429, headers: { 'retry-after': '0' } }));
  await rejectsWith('rate_limited', () => fetchProgsityStandings(SLUG));

  const requests = stub(() => new Response('slow down', { status: 429, headers: { 'retry-after': '120' } }));
  await rejectsWith('rate_limited', () => fetchProgsityStandings(SLUG));
  assert.equal(requests.length, 1);
});

test('invalid slugs never reach the network', async () => {
  const requests = stub(() => Response.json(meta()));
  for (const slug of ['', '../x', 'a/b', 'a?b=1', 'x'.repeat(101)]) {
    await rejectsWith('invalid_slug', () => fetchProgsityStandings(slug));
  }
  assert.equal(requests.length, 0);
});

test('non-team entries shown on the public board are not ranked', async () => {
  const guest = row(1, 'g1', [], { entryType: 'guest' });
  board({ 1: standings(1, [guest, ROWS[0]], { total: 2, totalPages: 1 }) });
  const result = await fetchProgsityStandings(SLUG);
  assert.deepEqual(result.standings.map(r => r.teamName), ['Team e1']);
});
