// Checks every worked number in docs/rsd/weekly-solo-rating-rules-20261231-rsd.md.
// Run: node --test scripts/weekly-solo-rules-reference.test.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import {
  ageWeight,
  buildTimeline,
  computeRating,
  contestScore,
  effectiveImportance,
  resolveStatuses,
  weekKey,
} from './weekly-solo-rules-reference.mjs';

const round = (id, start, end, status, baseImportance, problems, validProblems = problems) => ({
  id,
  start,
  end,
  status,
  baseImportance,
  problems,
  validProblems,
});
const A = (solved) => ({ attended: true, solved });
const E = { excused: true };
const C = { cheated: true };
const near = (actual, expected, digits = 4) =>
  assert.equal(actual.toFixed(digits), expected.toFixed(digits));

// ---------------------------------------------------------------- RSD timeline
const DHAKA = '+06:00';
const ROUNDS = [
  round('R1', `2027-01-09T15:00:00${DHAKA}`, `2027-01-09T17:30:00${DHAKA}`, 'rated', 1, 8),
  round('R2', `2027-01-16T15:00:00${DHAKA}`, `2027-01-16T17:30:00${DHAKA}`, 'rated', 1, 8),
  round('R3', `2027-01-23T15:00:00${DHAKA}`, `2027-01-23T17:00:00${DHAKA}`, 'rated', 0.5, 8),
  round('R4', `2027-01-30T15:00:00${DHAKA}`, `2027-01-30T17:30:00${DHAKA}`, 'cancelled', 1, 8),
  round('R5', `2027-03-06T15:00:00${DHAKA}`, `2027-03-06T17:30:00${DHAKA}`, 'rated', 1, 8),
  round('R6', `2027-03-10T19:00:00${DHAKA}`, `2027-03-10T21:30:00${DHAKA}`, 'rated', 1, 8),
  round('R7', `2027-03-13T15:00:00${DHAKA}`, `2027-03-13T17:30:00${DHAKA}`, 'unrated', 1, 8),
  round('R8', `2027-03-20T10:00:00${DHAKA}`, `2027-03-20T15:00:00${DHAKA}`, 'rated', 1.5, 10),
  round('R9', `2027-03-27T15:00:00${DHAKA}`, `2027-03-27T17:30:00${DHAKA}`, 'rated', 1, 8, 5),
  round('R10', `2027-04-03T15:00:00${DHAKA}`, `2027-04-03T17:30:00${DHAKA}`, 'rated', 1, 8),
];
const TIMELINE = buildTimeline(ROUNDS);
const JOINED = `2026-12-01T00:00:00${DHAKA}`;
const member = (joinedAt, results, timeline = TIMELINE) => ({
  joinedAt,
  results: Object.fromEntries(
    results.map((result, i) => [timeline[i].id, result]).filter(([, result]) => result),
  ),
});
const MEMBERS = {
  P1: member(JOINED, [A(5), A(4), A(7), A(5), A(6), A(7), A(3), A(6)]),
  P2: member(JOINED, [A(4), null, A(6), A(4), A(5), null, A(2), A(5)]),
  P3: member(JOINED, [A(3), A(3), A(5), null, null, A(4), A(2), A(4)]),
  P4: member(JOINED, [A(6), null, null, A(6), A(5), A(8), null, A(7)]),
  P5: member(`2027-03-01T00:00:00${DHAKA}`, [null, null, null, null, A(2), A(3), A(0), E]),
  P6: member(JOINED, [A(5), A(5), A(6), A(5), null, E, null, A(5)]),
};

test('decay weights follow the 10-contest half-life', () => {
  near(ageWeight(0), 1);
  near(ageWeight(1), 0.933, 3);
  near(ageWeight(10), 0.5);
  near(ageWeight(20), 0.25);
});

test('scores scale to 8 problems', () => {
  near(contestScore(7, 10), 5.6);
  near(contestScore(5, 8), 5);
  near(contestScore(3, 5), 4.8);
  near(contestScore(0, 8), 0);
  assert.throws(() => contestScore(9, 8), RangeError);
});

test('broken problems reduce weight or make the round unrated', () => {
  assert.equal(effectiveImportance(1, 6), 1);
  assert.equal(effectiveImportance(1, 5), 0.5);
  assert.equal(effectiveImportance(1, 4), 0.5);
  assert.equal(effectiveImportance(1.5, 5), 0.75);
  assert.equal(effectiveImportance(1, 3), null);
  assert.throws(() => effectiveImportance(2.5, 8), RangeError);
});

test('weeks run Saturday to Friday in Bangladesh time', () => {
  assert.equal(weekKey(`2027-03-06T00:00:00${DHAKA}`), '2027-03-06');
  assert.equal(weekKey(`2027-03-12T23:30:00${DHAKA}`), '2027-03-06');
  assert.equal(weekKey('2027-03-12T17:30:00Z'), '2027-03-06'); // Friday 23:30 in Dhaka
  assert.equal(weekKey('2027-03-12T18:30:00Z'), '2027-03-13'); // Saturday 00:30 in Dhaka
});

test('timeline drops unrated and cancelled rounds and orders by start', () => {
  assert.deepEqual(
    TIMELINE.map((contest) => contest.id),
    ['R1', 'R2', 'R3', 'R5', 'R6', 'R8', 'R9', 'R10'],
  );
  assert.deepEqual(
    TIMELINE.map((contest) => contest.importance),
    [1, 1, 0.5, 1, 1, 1.5, 0.5, 1],
  );
  assert.equal(TIMELINE[3].week, TIMELINE[4].week); // R5 and R6: double week
  const shuffled = buildTimeline([...ROUNDS].reverse()); // late import lands by start time
  assert.deepEqual(shuffled.map((contest) => contest.id), TIMELINE.map((contest) => contest.id));
});

test('overlapping rated rounds are rejected', () => {
  assert.throws(
    () =>
      buildTimeline([
        round('X', `2027-05-01T15:00:00${DHAKA}`, `2027-05-01T17:30:00${DHAKA}`, 'rated', 1, 8),
        round('Y', `2027-05-01T17:00:00${DHAKA}`, `2027-05-01T19:00:00${DHAKA}`, 'rated', 1, 8),
      ]),
    /overlap/,
  );
});

test('RSD timeline: statuses, scores and ratings', () => {
  const expected = {
    P1: ['attended', 'attended', 'attended', 'attended', 'attended', 'attended', 'attended', 'attended'],
    P2: ['attended', 'free', 'attended', 'attended', 'attended', 'zero', 'attended', 'attended'],
    P3: ['attended', 'attended', 'attended', 'free', 'free', 'attended', 'attended', 'attended'],
    P4: ['attended', 'zero', 'zero', 'attended', 'attended', 'attended', 'free', 'attended'],
    P5: ['zero', 'attended', 'attended', 'attended', 'excused'],
    P6: ['attended', 'attended', 'attended', 'attended', 'zero', 'excused', 'zero', 'attended'],
  };
  const ratings = {
    P1: [32.4065, 5.9713, 5.427, false],
    P2: [18.1692, 5.3116, 3.4207, false],
    P3: [15.2652, 4.4012, 3.4684, false],
    P4: [27.6591, 5.5048, 5.0245, false],
    P5: [4.7585, 3.3425, 1.4237, true],
    P6: [17.2872, 4.6655, 3.7053, false],
  };
  for (const [name, statuses] of Object.entries(expected)) {
    const result = computeRating(TIMELINE, MEMBERS[name]);
    assert.deepEqual(result.rows.map((row) => row.status), statuses, name);
    const [numerator, denominator, rating, provisional] = ratings[name];
    near(result.numerator, numerator);
    near(result.denominator, denominator);
    near(result.rating, rating);
    assert.equal(result.provisional, provisional, name);
  }
  const p1 = computeRating(TIMELINE, MEMBERS.P1).rows;
  assert.deepEqual(p1.map((row) => row.age), [7, 6, 5, 4, 3, 2, 1, 0]);
  assert.deepEqual(
    p1.map((row) => row.score.toFixed(2)),
    ['5.00', '4.00', '7.00', '5.00', '6.00', '5.60', '4.80', '6.00'],
  );
  assert.equal(computeRating(TIMELINE, MEMBERS.P5).attendedCount, 3);
});

test('RSD timeline: history revision after each contest', () => {
  const after = (name) =>
    TIMELINE.map((_, position) => computeRating(TIMELINE, MEMBERS[name], undefined, position).rating.toFixed(4));
  assert.deepEqual(after('P4'), ['6.0000', '6.0000', '2.2675', '3.4527', '3.8455', '4.5860', '4.5860', '5.0245']);
  assert.deepEqual(after('P6'), ['5.0000', '5.0000', '5.2171', '5.1481', '5.1481', '5.1481', '3.3521', '3.7053']);
  assert.equal(computeRating(TIMELINE, MEMBERS.P4, undefined, 1).rows[1].status, 'free');
  assert.equal(computeRating(TIMELINE, MEMBERS.P4, undefined, 2).rows[1].status, 'zero');
});

// ------------------------------------------------------- decision table cases
// Contest n is held on the Saturday of week n, so no two share a week.
const weekly = (count, overrides = {}) =>
  buildTimeline(
    Array.from({ length: count }, (_, i) => {
      const n = i + 1;
      const start = new Date(Date.parse(`2027-01-02T15:00:00${DHAKA}`) + i * 7 * 86400000);
      const end = new Date(start.getTime() + 2.5 * 3600000);
      return {
        ...round(String(n), start.toISOString(), end.toISOString(), 'rated', 1, 8),
        ...overrides[n],
      };
    }),
  );
// pattern: { contestNumber: 'A' | 'M' | 'E' | 'C' }; unspecified contests are attended.
const statusesFor = (timeline, pattern, joinedAt = JOINED) => {
  const results = {};
  for (const contest of timeline) {
    const code = pattern[contest.id] ?? 'A';
    if (code === 'A') results[contest.id] = A(5);
    if (code === 'E') results[contest.id] = E;
    if (code === 'C') results[contest.id] = C;
  }
  return Object.fromEntries(
    resolveStatuses(timeline, { joinedAt, results }).map((row) => [row.contest.id, row.status]),
  );
};
const W40 = weekly(40);

test('A/M/A: an isolated miss is free', () => {
  assert.equal(statusesFor(W40, { 10: 'M' })['10'], 'free');
});

test('A/M/M/A: both misses count 0 and the pass is available again (example 1)', () => {
  const s = statusesFor(W40, { 20: 'M', 21: 'M', 23: 'M' });
  assert.deepEqual([s['20'], s['21'], s['23']], ['zero', 'zero', 'free']);
});

test('rolling window replaces fixed blocks (example 2)', () => {
  const s = statusesFor(W40, { 19: 'M', 22: 'M' });
  assert.deepEqual([s['19'], s['22']], ['free', 'zero']);
  assert.equal(statusesFor(W40, { 19: 'M', 38: 'M' })['38'], 'zero');
  assert.equal(statusesFor(W40, { 19: 'M', 39: 'M' })['39'], 'free');
});

test('excused contests are skipped when looking back and forward (examples 3, 4)', () => {
  const s3 = statusesFor(W40, { 10: 'M', 11: 'E', 12: 'M' });
  assert.deepEqual([s3['10'], s3['11'], s3['12']], ['zero', 'excused', 'zero']);
  assert.equal(statusesFor(W40, { 10: 'E', 11: 'M' })['11'], 'free');
});

test('an unrated round neither breaks a miss streak nor ages results (example 5)', () => {
  const timeline = weekly(17, { 16: { status: 'unrated' } });
  const s = statusesFor(timeline, { 15: 'M', 17: 'M' });
  assert.deepEqual([s['15'], s['17']], ['zero', 'zero']);
  const ages = computeRating(timeline, { joinedAt: JOINED, results: {} }).rows;
  assert.equal(ages.find((row) => row.contest.id === '14').age, 2);
});

test('join cutoff and first miss (example 6)', () => {
  const joinedAt = W40[11].start; // joined at the start of contest 12
  const s = statusesFor(W40, { 12: 'M', 14: 'M' }, joinedAt);
  assert.equal(s['11'], undefined);
  assert.deepEqual([s['12'], s['13'], s['14']], ['zero', 'attended', 'free']);
});

test('double week: one absence event (example 11)', () => {
  const timeline = weekly(33, {
    31: { start: `2027-07-28T19:00:00${DHAKA}`, end: `2027-07-28T21:30:00${DHAKA}` },
  });
  assert.equal(timeline[29].week, timeline[30].week);
  const free = statusesFor(timeline, { 30: 'M', 31: 'M' });
  assert.deepEqual([free['30'], free['31']], ['free', 'free']);
  const cancelled = statusesFor(timeline, { 30: 'M', 31: 'M', 32: 'M' });
  assert.deepEqual([cancelled['30'], cancelled['31'], cancelled['32']], ['zero', 'zero', 'zero']);
  const one = statusesFor(timeline, { 31: 'M' });
  assert.equal(one['31'], 'free');
  const first = statusesFor(timeline, { 30: 'M' });
  assert.equal(first['30'], 'free');
});

test('cheating counts 0, is not attendance and is not a miss', () => {
  const s1 = statusesFor(W40, { 10: 'C', 11: 'M' });
  assert.deepEqual([s1['10'], s1['11']], ['cheated', 'zero']);
  const s2 = statusesFor(W40, { 10: 'M', 11: 'C', 12: 'M' });
  assert.deepEqual([s2['10'], s2['11'], s2['12']], ['free', 'cheated', 'zero']);
  const results = { [W40[0].id]: C };
  const rating = computeRating(W40.slice(0, 1), { joinedAt: JOINED, results });
  assert.equal(rating.rating, 0);
  assert.equal(rating.attendedCount, 0);
});

test('more than 5 excused in the last 20 makes the rating provisional (example 10)', () => {
  const pattern = { 21: 'E', 22: 'E', 23: 'E', 24: 'E', 25: 'E' };
  assert.equal(computeRating(W40, { joinedAt: JOINED, results: resultsFrom(pattern) }).provisional, false);
  pattern[26] = 'E';
  assert.equal(computeRating(W40, { joinedAt: JOINED, results: resultsFrom(pattern) }).provisional, true);
});

function resultsFrom(pattern) {
  const results = {};
  for (const contest of W40) {
    const code = pattern[contest.id] ?? 'A';
    results[contest.id] = code === 'E' ? E : A(5);
  }
  return results;
}

test('cost of misses for a steady 5-solve member over 40 contests', () => {
  const rate = (pattern, asOf = 39) =>
    computeRating(W40, { joinedAt: JOINED, results: resultsWithMisses(pattern) }, undefined, asOf).rating;
  near(rate({ 20: 'M', 21: 'M' }), 4.8150);
  near(1 - rate({ 20: 'M', 21: 'M' }, 20) / 5, 0.1688);
  near(rate({ 19: 'M', 22: 'M' }), 4.8957);
  near(rate({ 39: 'M', 40: 'M' }), 4.3096);
});

function resultsWithMisses(pattern) {
  const results = {};
  for (const contest of W40) if (pattern[contest.id] !== 'M') results[contest.id] = A(5);
  return results;
}

// ------------------------------------------------- #121 contract sample values
test('contract outputs: pass state and share of rating', () => {
  const passFrom = (name) => {
    const { passAvailableFrom } = computeRating(TIMELINE, MEMBERS[name]);
    return passAvailableFrom === null ? null : passAvailableFrom + 1; // 1-based position
  };
  assert.deepEqual(['P1', 'P2', 'P3', 'P4', 'P5', 'P6'].map(passFrom), [null, 22, 25, 27, null, null]);
  const p4 = computeRating(TIMELINE, MEMBERS.P4).rows;
  assert.deepEqual(
    p4.map((row) => row.share.toFixed(4)),
    ['0.1118', '0.1199', '0.0642', '0.1377', '0.1476', '0.2372', '0.0000', '0.1817'],
  );
  near(p4.reduce((sum, row) => sum + row.share, 0), 1);
  assert.equal(computeRating(TIMELINE, MEMBERS.P5).excusedRecent, 1);
});

// ------------------------------------------------- #122 hand-calculated fixture
const FIXTURE = JSON.parse(
  readFileSync(new URL('../server/tests/fixtures/weekly-solo-rating-fixtures.json', import.meta.url), 'utf8'),
);
const within = (actual, expected, tolerance, label) =>
  assert.ok(Math.abs(actual - expected) <= tolerance, `${label}: ${actual} vs ${expected}`);

test('fixture: ages 0, 10 and 20 weigh exactly 1, 0.5 and 0.25', () => {
  const byAge = Object.fromEntries(FIXTURE.expectedTimeline.map((row) => [row.age, row]));
  assert.deepEqual([byAge[0].ageWeight, byAge[10].ageWeight, byAge[20].ageWeight], [1, 0.5, 0.25]);
  assert.deepEqual([byAge[10].weight, byAge[20].weight], [0.75, 0.125]); // long mock and easy round
});

test('fixture: a reviewer can recompute every total from the fixture alone', () => {
  for (const member of FIXTURE.expectedMembers) {
    const counted = member.rows.filter((row) => row.counted);
    const numerator = counted.reduce((sum, row) => sum + row.weight * row.score, 0);
    const denominator = counted.reduce((sum, row) => sum + row.weight, 0);
    within(numerator, member.numerator, FIXTURE.tolerance, `${member.memberId} numerator`);
    within(denominator, member.denominator, FIXTURE.tolerance, `${member.memberId} denominator`);
    if (member.rating === null) assert.equal(denominator, 0);
    else within(numerator / denominator, member.rating, FIXTURE.tolerance, `${member.memberId} rating`);
  }
});

test('fixture: the reference model reproduces the expected values', () => {
  const importance = FIXTURE.config.importance;
  const timeline = buildTimeline(
    FIXTURE.inputRounds.map((round) => ({
      id: round.id,
      start: round.startsAt,
      end: round.endsAt,
      status: round.status,
      baseImportance: importance[round.kind],
      problems: round.plannedProblems,
      validProblems: round.plannedProblems - round.removedProblems.length,
    })),
  );
  assert.deepEqual(
    timeline.map((contest) => contest.id),
    FIXTURE.expectedTimeline.map((row) => row.contestId),
  );
  for (const member of FIXTURE.members) {
    const results = {};
    for (const result of member.results) {
      if (result.submitted) results[result.contestId] = { attended: true, solved: result.solvedProblems.length };
    }
    for (const excuse of member.excuses) {
      if (excuse.decision === 'approved') results[excuse.contestId] = { excused: true };
    }
    const actual = computeRating(timeline, { joinedAt: member.joinedAt, results });
    const expected = FIXTURE.expectedMembers.find((row) => row.memberId === member.id);
    assert.deepEqual(
      actual.rows.map((row) => [row.contest.id, row.status]),
      expected.rows.map((row) => [row.contestId, row.status]),
      member.id,
    );
    within(actual.numerator, expected.numerator, 1e-6, `${member.id} numerator`);
    within(actual.denominator, expected.denominator, 1e-6, `${member.id} denominator`);
    if (expected.rating === null) assert.equal(actual.rating, null);
    else within(actual.rating, expected.rating, 1e-6, `${member.id} rating`);
    assert.equal(actual.provisional, expected.provisional, `${member.id} provisional`);
    assert.equal(actual.attendedCount, expected.attendedCount, `${member.id} attended`);
  }
});

test('fixture: covers every case the issue asks for', () => {
  const rows = Object.fromEntries(FIXTURE.expectedMembers.map((member) => [member.memberId, member]));
  const status = (memberId, contestId) => rows[memberId].rows.find((row) => row.contestId === contestId);
  assert.equal(status('ana', 'C18'), undefined); // pre-join result ignored
  assert.deepEqual([status('ana', 'C20').status, status('ana', 'C20').score], ['attended', 0]); // attended zero
  assert.deepEqual([status('cy', 'C19').status, status('cy', 'C19').score], ['zero', 0]); // unexcused zero
  assert.equal(status('bo', 'C20').status, 'free'); // pass
  assert.deepEqual([rows.dee.rating, rows.dee.rank, rows.dee.countedCount], [null, null, 0]); // no history
  assert.equal(rows.steady.rating, 4); // chronology case: constant score
  assert.deepEqual(
    ['bo', 'steady', 'ana', 'cy'].map((id) => rows[id].rank),
    [1, 2, 3, 4],
  );
});
