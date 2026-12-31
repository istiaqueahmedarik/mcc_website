// Reference model of the proposed Weekly Solo rating rules (issues #119, #120).
// It exists only to check the worked examples in
// docs/rsd/weekly-solo-rating-rules-20261231-rsd.md. It is not production code;
// the real implementation belongs to issues #124-#127.

export const DEFAULT_CONFIG = Object.freeze({
  halfLifeContests: 10,
  passWindow: 20,
  maxExcusedInWindow: 5,
  provisionalMinAttended: 5,
  scoreBaseline: 8,
  minValidProblemsFullWeight: 6,
  minValidProblemsRated: 4,
  reducedWeightFactor: 0.5,
  maxImportance: 2,
  doubleWeekOneEvent: true,
  timeZoneOffsetMinutes: 6 * 60, // Asia/Dhaka, no daylight saving
});

const DAY_MS = 24 * 60 * 60 * 1000;
const SATURDAY = 6;

export function ageWeight(age, halfLifeContests = DEFAULT_CONFIG.halfLifeContests) {
  return 2 ** (-age / halfLifeContests);
}

export function contestScore(solved, validProblems, baseline = DEFAULT_CONFIG.scoreBaseline) {
  if (!Number.isInteger(solved) || solved < 0 || solved > validProblems) {
    throw new RangeError(`solved must be an integer from 0 to ${validProblems}`);
  }
  return (baseline * solved) / validProblems;
}

// Importance after broken problems are removed. Returns null when the round
// must become unrated.
export function effectiveImportance(baseImportance, validProblems, cfg = DEFAULT_CONFIG) {
  if (!(baseImportance > 0 && baseImportance <= cfg.maxImportance)) {
    throw new RangeError(`importance must be above 0 and at most ${cfg.maxImportance}`);
  }
  if (validProblems < cfg.minValidProblemsRated) return null;
  if (validProblems < cfg.minValidProblemsFullWeight) {
    return baseImportance * cfg.reducedWeightFactor;
  }
  return baseImportance;
}

// Saturday (local date) that starts the Saturday-to-Friday week containing the
// contest start, in the configured time zone.
export function weekKey(startIso, cfg = DEFAULT_CONFIG) {
  const local = new Date(Date.parse(startIso) + cfg.timeZoneOffsetMinutes * 60 * 1000);
  const daysSinceSaturday = (local.getUTCDay() - SATURDAY + 7) % 7;
  return new Date(local.getTime() - daysSinceSaturday * DAY_MS).toISOString().slice(0, 10);
}

// rounds: [{ id, start, end, status: 'rated'|'unrated'|'cancelled',
//            baseImportance, problems, validProblems }]
// Returns the rated timeline in start order. Unrated and cancelled rounds,
// and rated rounds left with too few valid problems, are dropped.
export function buildTimeline(rounds, cfg = DEFAULT_CONFIG) {
  const rated = [];
  for (const round of rounds) {
    if (round.status !== 'rated') continue;
    const importance = effectiveImportance(round.baseImportance, round.validProblems, cfg);
    if (importance === null) continue;
    rated.push({ ...round, importance, week: weekKey(round.start, cfg) });
  }
  rated.sort((a, b) => Date.parse(a.start) - Date.parse(b.start));
  for (let i = 1; i < rated.length; i += 1) {
    if (Date.parse(rated[i].start) < Date.parse(rated[i - 1].end)) {
      throw new Error(`rated rounds ${rated[i - 1].id} and ${rated[i].id} overlap`);
    }
  }
  return rated.map((contest, position) => ({ ...contest, position }));
}

// member: { joinedAt, results: { [contestId]: { attended: true, solved }
//                                           | { excused: true }
//                                           | { cheated: true } } }
// A contest with no entry is a miss.
export function resolveStatuses(timeline, member, cfg = DEFAULT_CONFIG) {
  const rows = timeline
    .filter((contest) => Date.parse(contest.start) >= Date.parse(member.joinedAt))
    .map((contest) => {
      const result = member.results[contest.id];
      let raw = 'miss';
      if (result?.excused) raw = 'excused';
      else if (result?.cheated) raw = 'cheated';
      else if (result?.attended) raw = 'attended';
      return { contest, raw, status: raw === 'miss' ? null : raw, result };
    });

  // Excused contests are skipped when looking for the previous or next contest.
  const seq = rows.filter((row) => row.raw !== 'excused');
  let i = 0;
  while (i < seq.length) {
    if (seq[i].raw !== 'miss') {
      i += 1;
      continue;
    }
    const event = [seq[i]];
    let j = i + 1;
    while (
      cfg.doubleWeekOneEvent &&
      j < seq.length &&
      seq[j].raw === 'miss' &&
      seq[j].contest.week === event[0].contest.week
    ) {
      event.push(seq[j]);
      j += 1;
    }

    const previous = seq[i - 1];
    const first = event[0].contest.position;
    const standing = rows.some(
      (row) =>
        row.status === 'free' &&
        row.contest.position < first &&
        row.contest.position >= first - (cfg.passWindow - 1),
    );
    let status = previous?.raw === 'attended' && !standing ? 'free' : 'zero';
    // A further miss straight after the event cancels the pass.
    if (status === 'free' && seq[j]?.raw === 'miss') status = 'zero';
    for (const row of event) row.status = status;
    i = j;
  }
  return rows;
}

export function computeRating(timeline, member, cfg = DEFAULT_CONFIG, asOfPosition = timeline.length - 1) {
  const visible = timeline.slice(0, asOfPosition + 1);
  const latest = visible.length - 1;
  const rows = resolveStatuses(visible, member, cfg).map((row) => {
    const age = latest - row.contest.position;
    const weight = ageWeight(age, cfg.halfLifeContests) * row.contest.importance;
    let score = null;
    if (row.status === 'attended') {
      score = contestScore(row.result.solved, row.contest.validProblems, cfg.scoreBaseline);
    } else if (row.status === 'zero' || row.status === 'cheated') {
      score = 0;
    }
    return { ...row, age, weight, score, counted: score !== null };
  });

  let numerator = 0;
  let denominator = 0;
  for (const row of rows) {
    if (!row.counted) continue;
    numerator += row.weight * row.score;
    denominator += row.weight;
  }
  for (const row of rows) row.share = row.counted ? row.weight / denominator : 0;
  const attendedCount = rows.filter((row) => row.status === 'attended').length;
  // The pass is free again 20 positions after the last standing free miss.
  const lastFree = rows.filter((row) => row.status === 'free').at(-1);
  const passAvailableFrom =
    lastFree && lastFree.contest.position + cfg.passWindow > latest
      ? lastFree.contest.position + cfg.passWindow
      : null;
  const excusedRecent = rows.filter(
    (row) => row.status === 'excused' && row.contest.position > latest - cfg.passWindow,
  ).length;

  return {
    rows,
    numerator,
    denominator,
    rating: denominator > 0 ? numerator / denominator : null,
    attendedCount,
    excusedRecent,
    // 0-based timeline position from which a new miss can be free; null = available now.
    passAvailableFrom,
    provisional:
      attendedCount < cfg.provisionalMinAttended || excusedRecent > cfg.maxExcusedInWindow,
  };
}
