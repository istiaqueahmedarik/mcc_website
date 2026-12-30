// Issue #112: load the real public Progsity board through the adapter and compare every row and cell
// with the raw upstream pages. Read-only, no credentials. Run from the repository root:
//   bun client/scripts/verify-progsity-live.ts
import { fetchProgsityStandings } from '../src/lib/data-sources/progsity.ts';
const slug = 'mu-cse-fest-2026-iupc';
const result = await fetchProgsityStandings(slug);
const raw: any[] = [];
for (const p of [1, 2]) {
  const r = await fetch(`https://api.progsity.io/v1/contests/${slug}/standings?view=auto&page=${p}`, { headers: { accept: 'application/json' } });
  raw.push(...(await r.json()).data.rows);
}
const flat = result.standings.flatMap((r: any) => [r, ...(r.skippedTeams || [])]);
const byName = new Map(flat.map((r: any) => [r.teamName + '|' + r.originalRank, r]));
let mismatches = 0, cellsChecked = 0;
for (const u of raw) {
  const m: any = byName.get(u.name.trim() + '|' + u.rank);
  if (!m) { mismatches++; console.log('missing', u.rank); continue; }
  const inst = u.identity?.institution?.trim() || '';
  if (m.institution !== inst || m.score !== u.solved || m.penalty !== u.penaltyMinutes) { mismatches++; console.log('row diff', u.rank); }
  for (const c of u.cells) {
    const s = m.problems.find((p: any) => p.label === c.letter); cellsChecked++;
    const ok = s && s.solved === c.solved && s.tries === c.attempts && s.penalty === (c.solved ? c.penaltyMinutes : 0) && !!s.firstSolved === !!c.firstSolve;
    if (!ok) { mismatches++; console.log('cell diff', u.rank, c.letter); }
  }
}
console.log(JSON.stringify({
  contest: result.contest, frozen: result.frozen, inProgress: result.inProgress,
  problems: result.problems.length, upstreamRows: raw.length, mappedRows: flat.length,
  rankedUniversities: result.standings.filter((r: any) => typeof r.displayRank === 'number').length,
  mistRows: result.standings.filter((r: any) => r.displayRank === '-').length,
  cellsChecked, mismatches,
  storesMemberNames: JSON.stringify(result).includes(raw[0].identity.members[0]),
}, null, 1));
