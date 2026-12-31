import { ProblemStat, UnifiedContest, UnifiedStandingsResponse, UnifiedStandingsRow, processCustomRanks } from './unified';

// Public, credential-free Progsity API. `view=auto` returns what the public standings page shows.
const API_ORIGIN = 'https://api.progsity.io';
const MAX_PAGES = 50;
const REQUEST_BUDGET_MS = 30_000;
const MAX_RETRY_WAIT_MS = 5_000;
const SLUG_PATTERN = /^[A-Za-z0-9_-]{1,100}$/;

export type ProgsityErrorCode =
  | 'invalid_slug'
  | 'not_found'
  | 'unsupported'
  | 'rate_limited'
  | 'unavailable'
  | 'malformed'
  | 'incomplete'
  | 'empty';

const MESSAGES: Record<ProgsityErrorCode, string> = {
  invalid_slug: 'This is not a valid Progsity contest link.',
  not_found: 'Progsity could not find this contest.',
  unsupported: 'Only public team contests with ICPC scoring can be imported from Progsity.',
  rate_limited: 'Progsity is limiting requests right now. Try again in a minute.',
  unavailable: 'Progsity did not respond. Try again later.',
  malformed: 'Progsity returned standings in an unexpected format, so nothing was imported.',
  incomplete: 'The Progsity standings changed or were incomplete while loading, so nothing was imported. Try again.',
  empty: 'This Progsity contest has no standings yet.',
};

export class ProgsityError extends Error {
  readonly code: ProgsityErrorCode;

  constructor(code: ProgsityErrorCode) {
    super(MESSAGES[code]);
    this.name = 'ProgsityError';
    this.code = code;
  }
}

type JsonObject = Record<string, any>;

const isObject = (value: unknown): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => Number.isSafeInteger(value) && (value as number) >= 0;
const isText = (value: unknown): value is string => typeof value === 'string';

function fail(code: ProgsityErrorCode): never {
  throw new ProgsityError(code);
}

function retryDelayMs(header: string | null): number | null {
  if (!header) return 1_000;
  const seconds = Number(header);
  const wait = Number.isFinite(seconds) ? seconds * 1_000 : Date.parse(header) - Date.now();
  if (!Number.isFinite(wait)) return 1_000;
  const bounded = Math.max(0, wait);
  return bounded <= MAX_RETRY_WAIT_MS ? bounded : null;
}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) return reject(new ProgsityError('unavailable'));
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(new ProgsityError('unavailable'));
    }, { once: true });
  });
}

async function requestData(path: string, signal: AbortSignal): Promise<JsonObject> {
  for (let attempt = 0; ; attempt++) {
    let response: Response;
    try {
      response = await fetch(`${API_ORIGIN}${path}`, {
        signal,
        redirect: 'error',
        cache: 'no-store',
        headers: { accept: 'application/json' },
      });
    } catch {
      fail('unavailable');
    }
    if (response.status === 429) {
      const wait = retryDelayMs(response.headers.get('retry-after'));
      if (attempt === 0 && wait !== null) {
        await sleep(wait, signal);
        continue;
      }
      fail('rate_limited');
    }
    if (response.status === 404) fail('not_found');
    if (!response.ok) fail('unavailable');
    let body: unknown;
    try {
      body = await response.json();
    } catch {
      fail('malformed');
    }
    if (!isObject(body) || body.success === false || !isObject(body.data)) fail('malformed');
    return body.data;
  }
}

function readContest(data: JsonObject, requestedSlug: string) {
  const contest = data.contest;
  if (!isObject(contest) || !isText(contest._id) || !contest._id || !isText(contest.slug) ||
      contest.slug.toLowerCase() !== requestedSlug.toLowerCase() || !SLUG_PATTERN.test(contest.slug) ||
      !isText(contest.title_en)) {
    fail('malformed');
  }
  const startsAt = Date.parse(contest.startAt);
  const endsAt = Date.parse(contest.endAt);
  if (!Number.isFinite(startsAt) || !Number.isFinite(endsAt) || endsAt < startsAt) fail('malformed');
  if (contest.visibility !== 'public' || contest.participation !== 'team' || contest.scoringFormat !== 'icpc') {
    fail('unsupported');
  }
  const titles = new Map<string, string>();
  if (Array.isArray(contest.problems)) {
    for (const problem of contest.problems) {
      if (isObject(problem) && isText(problem.letter) && isText(problem.title_en) && problem.title_en.trim()) {
        titles.set(problem.letter, problem.title_en.trim());
      }
    }
  }
  const unified: UnifiedContest = {
    id: contest._id,
    slug: contest.slug,
    title: contest.title_en.trim() || contest.slug,
    provider: 'progsity',
    startsAt: new Date(startsAt).toISOString(),
    durationMinutes: Math.round((endsAt - startsAt) / 60_000),
  };
  return { contest: unified, titles, endsAt };
}

interface PageShape {
  total: number;
  totalPages: number;
  limit: number;
  frozen: boolean;
}

function readPage(data: JsonObject, pageNumber: number, slug: string, expected: PageShape | null): PageShape {
  if (!Array.isArray(data.rows) || !Array.isArray(data.problems)) fail('malformed');
  if (isObject(data.contest) && data.contest.slug !== slug) fail('malformed');
  const { total, totalPages, limit, page } = data;
  if (!isCount(total) || !isCount(totalPages) || !Number.isSafeInteger(limit) || limit < 1) fail('malformed');
  if (total === 0) fail('empty');
  if (page !== pageNumber || totalPages !== Math.ceil(total / limit) || data.rows.length > limit) fail('malformed');
  if (totalPages > MAX_PAGES) fail('incomplete');
  const shape: PageShape = { total, totalPages, limit, frozen: data.frozen === true };
  if (expected && (shape.total !== expected.total || shape.totalPages !== expected.totalPages ||
      shape.limit !== expected.limit || shape.frozen !== expected.frozen)) {
    fail('incomplete');
  }
  return shape;
}

function readProblems(rawProblems: unknown[], titles: Map<string, string>) {
  const problems = rawProblems.map((problem) => {
    if (!isObject(problem) || !isText(problem.letter) || !problem.letter.trim() ||
        !isCount(problem.solvedCount) || !isCount(problem.attemptedCount)) {
      fail('malformed');
    }
    const label = problem.letter.trim();
    return {
      label,
      title: titles.get(label) || `Problem ${label}`,
      solvedBy: problem.solvedCount,
      attemptedBy: problem.attemptedCount,
    };
  });
  if (new Set(problems.map(problem => problem.label)).size !== problems.length) fail('malformed');
  return problems;
}

function readCell(cell: unknown, labels: Set<string>): ProblemStat {
  if (!isObject(cell) || !isText(cell.letter) || !labels.has(cell.letter) || typeof cell.solved !== 'boolean' ||
      !isCount(cell.attempts)) {
    fail('malformed');
  }
  const pending = cell.pending == null ? 0 : cell.pending;
  if (!isCount(pending)) fail('malformed');
  if (cell.solved && (!isCount(cell.solvedAtMinute) || !isCount(cell.penaltyMinutes) || cell.attempts < 1)) {
    fail('malformed');
  }
  return {
    label: cell.letter,
    title: '',
    solved: cell.solved,
    // Progsity counts the accepted run in `attempts`, matching the Toph and BASPOJ `tries` field.
    tries: cell.attempts,
    penalty: cell.solved ? cell.penaltyMinutes : 0,
    firstSolved: cell.firstSolve === true,
    ...(cell.solved ? { solvedAtMinute: cell.solvedAtMinute } : {}),
    ...(pending > 0 ? { pending } : {}),
  };
}

interface ParsedRow {
  entryId: string;
  entryType: string;
  rank: number;
  row: UnifiedStandingsRow;
}

function readRow(raw: unknown, problems: { label: string; title: string }[]): ParsedRow {
  if (!isObject(raw) || !isText(raw.entryId) || !raw.entryId || !Number.isSafeInteger(raw.rank) || raw.rank < 1 ||
      !isText(raw.name) || !isCount(raw.solved) || !isCount(raw.penaltyMinutes) || !Array.isArray(raw.cells)) {
    fail('malformed');
  }
  const labels = new Set(problems.map(problem => problem.label));
  const cells = new Map<string, ProblemStat>();
  for (const rawCell of raw.cells) {
    const cell = readCell(rawCell, labels);
    if (cells.has(cell.label)) fail('malformed');
    cells.set(cell.label, cell);
  }
  const solvedCells = Array.from(cells.values()).filter(cell => cell.solved).length;
  if (solvedCells !== raw.solved) fail('malformed');
  const institution = isObject(raw.identity) && isText(raw.identity.institution) ? raw.identity.institution.trim() : '';
  return {
    entryId: raw.entryId,
    entryType: isText(raw.entryType) ? raw.entryType : '',
    rank: raw.rank,
    row: {
      originalRank: raw.rank,
      displayRank: raw.rank,
      teamName: raw.name.trim() || 'Unknown',
      institution,
      score: raw.solved,
      penalty: raw.penaltyMinutes,
      problems: problems.map(({ label, title }) => {
        const cell = cells.get(label);
        return cell ? { ...cell, title } : { label, title, solved: false, tries: 0, penalty: 0, firstSolved: false };
      }),
    },
  };
}

/**
 * Loads a complete Progsity board or throws a ProgsityError. Never returns a partial board:
 * every page must agree on its totals, and the distinct entries must match the reported total.
 */
export async function fetchProgsityStandings(slug: string): Promise<UnifiedStandingsResponse> {
  if (!isText(slug) || !SLUG_PATTERN.test(slug)) fail('invalid_slug');
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_BUDGET_MS);
  try {
    const { signal } = controller;
    const meta = await requestData(`/v1/contests/${encodeURIComponent(slug)}`, signal);
    const { contest, titles, endsAt } = readContest(meta, slug);
    const standingsPath = `/v1/contests/${encodeURIComponent(contest.slug)}/standings?view=auto&page=`;

    const first = await requestData(`${standingsPath}1`, signal);
    const shape = readPage(first, 1, contest.slug, null);
    const problems = readProblems(first.problems, titles);
    const pages = [first];
    for (let pageNumber = 2; pageNumber <= shape.totalPages; pageNumber++) {
      const page = await requestData(`${standingsPath}${pageNumber}`, signal);
      readPage(page, pageNumber, contest.slug, shape);
      pages.push(page);
    }

    const entries = new Map<string, { parsed: ParsedRow; source: string }>();
    for (const page of pages) {
      for (const raw of page.rows) {
        const parsed = readRow(raw, problems);
        const source = JSON.stringify(raw);
        const existing = entries.get(parsed.entryId);
        // A changed duplicate means the board moved between page requests.
        if (existing && existing.source !== source) fail('incomplete');
        if (!existing) entries.set(parsed.entryId, { parsed, source });
      }
    }
    if (entries.size !== shape.total) fail('incomplete');

    const rows = Array.from(entries.values())
      .map(entry => entry.parsed)
      .filter(entry => entry.entryType === 'team')
      .sort((a, b) => a.rank - b.rank)
      .map(entry => entry.row);
    if (rows.length === 0) fail('empty');

    return {
      contest,
      problems,
      standings: processCustomRanks(rows),
      frozen: shape.frozen,
      inProgress: Date.now() < endsAt,
    };
  } catch (error) {
    if (error instanceof ProgsityError) throw error;
    throw new ProgsityError(controller.signal.aborted ? 'unavailable' : 'malformed');
  } finally {
    clearTimeout(timeout);
  }
}
