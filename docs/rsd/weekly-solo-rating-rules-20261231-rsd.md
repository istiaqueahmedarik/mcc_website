# Weekly Solo rating rules: scoring, contest order, attendance and free pass

Issues #119 and #120, under epic #118. Date: 2026-12-31. Status: draft for maintainer approval.

This document only records rules. It adds no code, schema or UI. Once approved, it feeds the shared rating contract in #121 and the hand-calculated fixtures in #122. A reference check (`scripts/weekly-solo-rules-reference.mjs` and its test) recomputes every number below. It is a checking aid, not the implementation; #124–#127 own the real code.

## Sources and labels

- `mcc_rating_small_pool_update.pdf` (8 December 2026, Section 5 added 31 December 2026): contest-count decay, 10-contest half-life, rolling free pass, and the six edge-case rules with worked examples.
- `mcc_rating_detailed_report.pdf` (28 November 2026, updated 8 and 31 December 2026): weighted average, contest weights, score normalization, provisional tag, website data model.
- Contributor answers to the gaps the PDFs left open, written on 31 December 2026.

Each rule carries one label:

- **Decided**: final in #118.
- **Proposed (research)**: from the PDFs.
- **Proposed (contributor)**: fills a gap the PDFs did not cover.

All proposals need maintainer approval, which #121 records. The research simulations were not reproduced; the formula outputs were.

---

## Part A: scoring and contest order (#119)

### A1. Which rounds exist for the rating

| Round status | Meaning | On the timeline? | Ages other contests? |
|---|---|---|---|
| Rated | Declared rated before it starts, held, results imported | Yes | Yes |
| Unrated | Declared unrated before it starts, or made unrated after a real fault within 48 hours of the end | No | No |
| Cancelled | Announced but not held | No | No |

- **Decided.** Age counts contests, not weeks. A calendar break alone does not age results. Two rated contests in one week take two positions.
- **Proposed (research).** Rated or unrated is fixed before the contest starts. Afterwards, only a real fault (a leak, a judge or platform outage, or a broken problem) lets the committee change it, within 48 hours of the end. An unrated or cancelled round is ignored completely: nobody gets a score or a 0, it does not age anyone's results, and for the attendance rules the next rated contest counts as the "next contest".
- **Proposed (contributor).** A round abandoned midway counts as a fault: the committee makes it unrated within 48 hours.

### A2. Order, overlapping rounds and late imports

- **Proposed (contributor).** Rated contests are ordered by their start time, as an exact moment in time.
- **Proposed (contributor).** Overlapping contests: only one can be rated, decided before they start. The system rejects two rated contests whose time windows overlap. Same-time rounds therefore never need a tie-break.
- **Proposed (contributor).** A late-imported rated contest takes its place by start time, not import time. Everything is recalculated and a change note is shown (B9).
- **Proposed (contributor).** A rating snapshot cannot be published while an earlier held rated contest still has no imported results. This keeps ages from shifting silently once those results arrive.

### A3. Age and decay weight

- **Decided.** For contest `k`, age `a_k` is the number of rated contests held after it on the timeline, whether or not this member took part. The latest contest has age 0.
- **Decided.** `w_k = 2 ** (-a_k / 10)`, calculated at full precision. Ages 0, 1, 10 and 20 weigh 1, about 0.933, 0.5 and 0.25.
- **Decided.** `half_life_contests = 10` is stored in config and returned by APIs. The 25-week and 13-week values are superseded.

### A4. Importance weight `c`

- **Proposed (research).** Regular round 1.0, long ICPC-style mock 1.5, easy or beginner round 0.5. The base weight is set before the contest starts. Every weight is above 0 and at most 2.
- **Proposed (contributor).** If broken problems are removed and 4 or 5 valid problems remain, the base weight is multiplied by 0.5: a regular round becomes 0.5 and a mock becomes 0.75. With fewer than 4 valid problems, the round becomes unrated. The committee decides this within 48 hours of the end.

### A5. Contest score

- **Decided.** The score comes from problems solved. Penalty only breaks ties in that contest's own standings (A8).
- **Proposed (contributor).** For every rated contest, `score = 8 × solved ÷ valid problems`. Solving 7 of 10 gives 5.6; solving 5 of 8 gives 5. The baseline 8 is a config value.
- **Proposed (contributor).** A rated contest must be planned with at least 6 valid problems. Without this, a 5-problem set would make each problem worth 1.6.
- Known effect: solving all of an easy 6-problem set also gives 8. A round that is easy on purpose should use the 0.5 weight (A4).

### A6. What counts as solved

- **Proposed (research).** A problem is solved if the member's own account got at least one accepted submission on it during the official contest window. Each problem counts once.
- **Proposed (contributor).** Upsolves never count. Only submissions made during the contest count; virtual or later participation does not. A late joiner has the same end time.
- **Proposed (research).** Solo only. Each roster member links one judge handle per platform, and only results from that handle are imported. Team or shared accounts are not imported for anyone. Using another person's account is an integrity case (B6).
- Solves on problems removed as broken do not count, because the score uses valid problems only.

### A7. Ties, precision and display

- **Proposed (research).** Within one contest's standings, ties on solved count are broken by penalty, as on the judge. The rating never uses penalty.
- **Proposed (contributor).** Ratings are calculated at full precision and shown with 2 decimals. The leaderboard is ranked on the unrounded value. Members with exactly equal ratings share a rank (1, 2, 2, 4). Tie-breaks for team selection belong to the selection rules (out of scope).

### A8. Configuration and bounds

| Setting | Initial value | Allowed range or note | Label |
|---|---|---|---|
| `half_life_contests` | 10 | 8–13 (tuning range) | Decided value, research range |
| `score_baseline` | 8 | positive integer | Proposed (contributor) |
| Importance: regular / long mock / easy | 1.0 / 1.5 / 0.5 | above 0, at most 2 | Proposed (research) |
| `min_valid_problems_full_weight` | 6 | — | Proposed (contributor) |
| `min_valid_problems_rated` | 4 | below this, the round becomes unrated | Proposed (contributor) |
| `reduced_weight_factor` | 0.5 | for 4–5 valid problems | Proposed (contributor) |
| `pass_window` | 20 rated contests | — | Proposed (research) |
| `max_excused_in_window` | 5 (in the last 20) | — | Proposed (research) |
| `provisional_min_attended` | 5 | — | Proposed (research) |
| `double_week_one_event` | on | — | Proposed (research) |
| Time zone / week | Asia/Dhaka, Saturday to Friday | — | Proposed (contributor) |
| Display decimals | 2 | ranking uses full precision | Proposed (contributor) |

- **Proposed (research).** Settings are announced before the season and frozen during it. A change applies from a named contest onward and shows a note.

### A9. Worked timeline (acceptance check for #119)

All dates are in 2027, Bangladesh time. February is an exam break.

| Round | Date | Status | Problems (valid) | Base `c` | Final `c` | Position | Age `a` | `w` | `w × c` |
|---|---|---|---|---|---|---|---|---|---|
| R1 | Sat 9 Jan | Rated | 8 | 1.0 | 1.0 | 1 | 7 | 0.6156 | 0.6156 |
| R2 | Sat 16 Jan | Rated | 8 | 1.0 | 1.0 | 2 | 6 | 0.6598 | 0.6598 |
| R3 | Sat 23 Jan | Rated, easy round | 8 | 0.5 | 0.5 | 3 | 5 | 0.7071 | 0.3536 |
| R4 | Sat 30 Jan | **Cancelled** | — | — | — | — | — | — | — |
| — | 31 Jan – 5 Mar | **Break**, nothing ages | — | — | — | — | — | — | — |
| R5 | Sat 6 Mar | Rated, **double week** | 8 | 1.0 | 1.0 | 4 | 4 | 0.7579 | 0.7579 |
| R6 | Wed 10 Mar | Rated, **double week** | 8 | 1.0 | 1.0 | 5 | 3 | 0.8123 | 0.8123 |
| R7 | Sat 13 Mar | **Unrated** (declared before the start) | — | — | — | — | — | — | — |
| R8 | Sat 20 Mar | Rated, 5-hour mock | 10 | 1.5 | 1.5 | 6 | 2 | 0.8706 | 1.3058 |
| R9 | Sat 27 Mar | Rated, 3 broken problems removed | 8 (5) | 1.0 | 0.5 | 7 | 1 | 0.9330 | 0.4665 |
| R10 | Sat 3 Apr | Rated | 8 | 1.0 | 1.0 | 8 | 0 | 1.0000 | 1.0000 |

Notes:

- R5 and R6 both fall in the week of Saturday 6 March, so they take two positions with different ages (4 and 3).
- R4 and R7 do not exist for the rating. The break does not age anything.
- If R9 had kept only 3 valid problems, it would be unrated and R10 would still have age 0.

Each member's scores at the snapshot after R10. Score = 8 × solved ÷ valid problems. "free" and "E" (excused) are left out of both sums. "0" is a counted miss. "—" means the contest was before the member joined.

| Member | R1 | R2 | R3 | R5 | R6 | R8 | R9 | R10 | Σ w·c·s | Σ w·c | Rating |
|---|---|---|---|---|---|---|---|---|---|---|---|
| P1 | 5.00 | 4.00 | 7.00 | 5.00 | 6.00 | **5.60** (7 of 10) | 4.80 (3 of 5) | 6.00 | 32.4065 | 5.9713 | **5.43** |
| P2 | 4.00 | free | 6.00 | 4.00 | 5.00 | 0 | 3.20 | 5.00 | 18.1692 | 5.3116 | **3.42** |
| P3 | 3.00 | 3.00 | 5.00 | free | free | 3.20 | 3.20 | 4.00 | 15.2652 | 4.4012 | **3.47** |
| P4 | 6.00 | 0 | 0 | 6.00 | 5.00 | 6.40 | free | 7.00 | 27.6591 | 5.5048 | **5.02** |
| P5 | — | — | — | 0 | 2.00 | 2.40 | 0.00 (attended) | E | 4.7585 | 3.3425 | **1.42** provisional |
| P6 | 5.00 | 5.00 | 6.00 | 5.00 | 0 | E | 0 | 5.00 | 17.2872 | 4.6655 | **3.71** |

What each member shows:

- **P1** attended everything. R8 shows the 7-of-10 normalization (5.6) and R9 the scaling to 5 valid problems (4.8).
- **P2** has an isolated miss at R2, which is free. A second isolated miss at R8 falls within 19 contests of that free miss, so it counts 0. Missing a mock costs more because its weight is 1.5.
- **P3** missed both contests of the double week after attending R3. That is one absence event, so both are free.
- **P4** missed R2 and R3 in a row (different weeks), so both count 0. With no free miss standing, the isolated miss at R9 is free.
- **P5** joined on 1 March. R1–R3 do not count. The first contest after joining was missed with no earlier attendance, so it counts 0. R9 is an attended zero-solve: one submission, no accepted problem. R10 is excused. With 3 attended contests the rating is provisional.
- **P6** attended R5 but missed R6, so the double week is treated as two normal contests and R6 is a single miss. R8 is excused and skipped, so R9 is the next contest. Missing it cancels the pass: R6 and R9 both count 0.

**History can change after a later contest.** P4's rating after each contest:

| After | R1 | R2 | R3 | R5 | R6 | R8 | R9 | R10 |
|---|---|---|---|---|---|---|---|---|
| P4 | 6.00 | 6.00 (R2 free) | 2.27 (R2 now 0) | 3.45 | 3.85 | 4.59 | 4.59 (R9 free) | 5.02 |
| P6 | 5.00 | 5.00 | 5.22 | 5.15 | 5.15 (R6 free) | 5.15 (R8 excused) | 3.35 (R6 now 0) | 3.71 |

A free miss costs nothing: P4's rating is unchanged from R8 to R9, because the weights of all older contests shrink by the same factor.

---

## Part B: attendance and free pass (#120)

### B1. Roster eligibility

- **Decided.** Every roster member has `joined_at`. Only rated contests that start at or after `joined_at` count for them. No retroactive penalty applies.
- **Proposed (contributor).** Long leave (an internship, a semester away) is handled as excused absences (B5). A member who leaves the club is removed from the public leaderboard. Their raw history is kept.

### B2. Status of each member in each rated contest

Each member gets exactly one final status for each rated contest that starts on or after `joined_at`:

| Status | When | Score | In both sums? | Counts as "attended" for the pass rule? | Counts toward the 5 for provisional? |
|---|---|---|---|---|---|
| Attended | At least one submission from the linked handle in the official window | 8 × solved ÷ valid (can be 0) | Yes | Yes | Yes |
| Zero | Missed, and the pass does not cover it | 0 | Yes | No | No |
| Free | Missed, and the pass covers it | — | No | No | No |
| Excused | Absence approved by the committee | — | No | Skipped entirely | No |
| Cheated | Integrity finding, after the member had a chance to respond | 0 | Yes | No (and it is not a miss either) | No |

- **Decided.** An attended zero-solve is different from a miss. A counted miss keeps its denominator weight.
- **Proposed (research).** Free and excused contests are left out of both sums.
- Imports must therefore tell "submitted, solved 0" apart from "did not submit" (input for #128–#130).

### B3. Rolling free pass

**Proposed (research).** This replaces the fixed 20-contest block in #118. A miss is free if both of these hold:

1. The member attended their previous rated contest. Excused contests are skipped when looking back. A cheated contest is not attendance.
2. The member has no other standing free miss in the previous 19 rated contests. These are counted on the timeline, like age.

If the member also misses their next rated contest (excused contests skipped), the pass is cancelled: both misses count 0. No free miss is then standing, so the pass is available again.

- The rating shown after the first miss treats it as free. After a second miss, it changes to 0 (B9).
- Two free misses are always at least 20 rated contests apart, and no contest number is special. "Block anchoring" and "block rollover" from #120 no longer apply, because there are no blocks.
- A cheated contest after a free miss is not a miss, so the free miss stays free (contributor). This protects an earlier free miss that was a real illness.

### B4. Two contests in one week

- **Proposed (research, marked as a guess).** Two rated contests in the same Saturday-to-Friday week (Bangladesh time, by start time), both missed, form one absence event. If the member attended the contest before, one pass covers both. If they also miss the next contest after that week, the whole event is cancelled and all three count 0.
- **Proposed (contributor).** If the member attended only one of the two, they are treated as two normal contests. The single miss is free if a pass is available.
- For the 19-contest check, each free contest of the event counts as a standing free miss.

### B5. Excused absences

- **Proposed (research).** Reasons are official MIST duty, or a documented illness or emergency. The request is made before the contest, or within 48 hours after it for an emergency. The committee approves it.
- An excused contest is left out of the sums, uses no pass, and is skipped when looking for the previous or next contest.
- After submitting, a member cannot be excused for leaving early, unless the judge or venue failed or a documented emergency happened during the contest. For a venue or judge failure, the committee excuses those affected, or makes the round unrated for everyone within 48 hours.
- **Proposed (contributor).** An excuse requested on time still applies if approved late, but all excuses must be decided before selection day.
- Store the reason, evidence, time requested and approver for each excuse.

### B6. Cheating

- **Proposed (research, refined by contributor).** A cheated contest scores 0 with no pass, once the member has had a chance to respond. It stays in both sums. It does not count as attendance for the pass rule or toward the 5 attended contests. It is also not a miss, so it does not cancel an earlier free miss.

### B7. Provisional ratings

- **Proposed (research).** A rating is provisional while the member has fewer than 5 attended contests, or when they have more than 5 excused contests in the last 20 rated contests. A provisional rating is shown with a tag, and the committee reviews it before any selection.
- #118 says "five counted contests". This proposal counts attended contests, so zeros, free misses and cheated contests do not lift the tag.

### B8. Decision table (acceptance check for #120)

A = attended, M = missed, E = excused, U = unrated round, C = cheated. Numbers are positions on the rated timeline unless the row says otherwise.

| Case | Timeline | Result | In the denominator? | Can it change later? |
|---|---|---|---|---|
| Join cutoff | Joined at the start of 12 | 1–11 not counted | 1–11 no | Only if `joined_at` is corrected |
| First miss, never attended | M12 A13 M14 (joined before 12) | 12 = 0, 14 free | 12 yes, 14 no | 14 becomes 0 if 15 is missed |
| A/M/A | A9 M10 A11 | 10 free | No | No, once 11 is attended |
| A/M/M/A | A19 M20 M21 A22 | 20 = 0, 21 = 0 | Yes, both | 20 changed from free to 0 when 21 was missed |
| Pass available again | A19 M20 M21 A22 M23 | 23 free | 23 no | 23 becomes 0 if 24 is missed |
| Block rollover (rolling window) | A18 M19 A20 A21 M22 | 19 free, 22 = 0; next free miss possible at 39 | 19 no, 22 yes | No |
| Pass exhausted | P2 in A9: free at R2, isolated miss at R8 | R8 = 0 | Yes | No |
| Partial attendance | Joined 50 minutes late, solved 2 of 8 | Attended, score 2.00 | Yes | Only by a result correction |
| Left early, asks to be excused | Submitted once, then left | Not allowed; score is what was solved | Yes | No |
| Attended, zero solves | One submission, nothing accepted | Attended, score 0 | Yes | No |
| Excused between misses | A9 M10 E11 M12 | 10 = 0, 12 = 0 | 10 and 12 yes, 11 no | No |
| Excused before a miss | A9 E10 M11 | 11 free | 10 and 11 no | 11 becomes 0 if 12 is missed |
| Unrated round between misses | A14 M15 U16 M17 (club round numbers) | 15 = 0, 17 = 0; 16 does not exist | 15 and 17 yes | Making a round unrated within 48 hours can change this |
| Double week, both missed | A29 M30 M31 A32 (30 and 31 in one week) | 30 and 31 free | No | All three become 0 if 32 is missed |
| Double week, one missed | A29 A30 M31 A32 | 31 free if a pass is available | No | 31 becomes 0 if 32 is missed |
| Cheated, then a miss | A9 C10 M11 | 10 = 0, 11 = 0 | Yes, both | No |
| Free miss, then cheated | A9 M10 C11 | 10 stays free, 11 = 0 | 10 no, 11 yes | No |
| Venue or judge failure | Power cut for half the room | Those affected are excused, or the round becomes unrated for everyone | Excused: no | Decided within 48 hours |
| Many excuses | 6 excused in the last 20 | Excused still count as neither score nor 0; rating marked provisional | Excused: no | Clears when the count drops to 5 |

**Denominator summary.** Attended contests (including zero solves), counted misses and cheated contests enter both sums. Free misses, excused contests, contests before `joined_at`, and unrated or cancelled rounds enter neither.

### B9. What can revise history

Ratings are always recalculated from the raw results; stored statuses are not edited in place. **Proposed (contributor):** each change below recalculates everything, and the leaderboard shows a note on what changed.

1. A second miss in a row turns an earlier free miss into 0 (expected, B3).
2. A round made unrated, or reduced to 0.5 weight, within 48 hours of its end.
3. A late-imported rated contest (A2).
4. A result correction: a rejudge, a wrong handle mapping, or a removed broken problem.
5. An excuse approved late (requested on time).
6. A cheating finding, after the member had a chance to respond.
7. A settings change, only from a named contest onward (A8).

### B10. Deadlines and selection day

| What | Deadline | Label |
|---|---|---|
| Rated or unrated, and base weight | Before the contest starts | Proposed (research) |
| Fault-based unrated, reduced weight, broken problems | Within 48 hours of the end | Proposed (research, contributor) |
| Excuse request | Before the contest, or within 48 hours after it for an emergency | Proposed (research) |
| Excuse decision | Before selection day | Proposed (contributor) |
| Selection-day ratings | Saved on selection day. After that, only cheating can reopen a team. The live leaderboard keeps updating. | Proposed (contributor) |

---

## Changes from the #118 text

1. **Free pass.** #118 has one isolated miss per fixed 20-contest block. This RSD proposes the rolling window (B3), which stops misses at 19 and 22 from both being free. The research reports the same accuracy within 0.2 points (not reproduced here).
2. **Normalization.** #118 left it open. This RSD proposes it for every rated contest (A5).
3. **Provisional.** #118 says five counted contests. This RSD proposes five attended contests, plus the excused-count trigger (B7).
4. **New proposals:** the time zone and week, overlapping rounds, broken problems, cheating, late excuses and selection day.

## Decisions for maintainer approval

1. Rolling free pass instead of fixed 20-contest blocks (B3).
2. Normalize every rated contest to 8 problems, with at least 6 valid problems planned (A5).
3. Broken problems: 4–5 valid gives weight × 0.5; fewer than 4 makes the round unrated (A4).
4. Only one of any overlapping contests can be rated, and publishing waits for earlier imports (A2).
5. Weeks run Saturday to Friday in Bangladesh time, by start time; double-week rules as in B4.
6. Cheating counts 0 with no pass, and is neither attendance nor a miss (B6).
7. Provisional means fewer than 5 attended contests, or more than 5 excused in the last 20 (B7).
8. Late excuses and the selection-day freeze (B5, B10).
9. Importance weights 1.0 / 1.5 / 0.5 with a cap of 2, and settings frozen per season (A4, A8).

## Out of scope

Schema, APIs, imports and screens (#123–#141). Team selection eligibility, quotas, trials and appeals. An Elo "form rating". Which platform hosts the rounds.

## Verification

- `node --test scripts/weekly-solo-rules-reference.test.mjs`: 18 passed, 0 failed.
- It checks: decay weights, normalization, broken-problem weights, the Saturday-to-Friday week in Bangladesh time, timeline filtering and ordering, rejection of overlapping rounds, every status and rating in A9, the history revisions for P4 and P6, every case in B8, the 11 worked examples from the research, and the research's cost figures.
- The cost figures reproduce for a steady 5-solve member over 40 contests: misses 20 and 21 give 4.82 (16.9% lost right after 21); 19 free and 22 give 4.90; misses 39 and 40 give 4.31.
- The research simulations (accuracy percentages) were not rerun.

## Handoff

- #121 records the approved choices from the list above as the shared contract.
- #122 can copy the A9 timeline as its first hand-calculated fixture.
- #126 should match B3, B4 and B8, including recomputing earlier statuses.
