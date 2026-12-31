# Weekly Solo rating: hand-calculated fixture

Issue #122 (epic #118). The rules and contract are in `docs/rsd/weekly-solo-rating-rules-20261231-rsd.md`. The fixture data is in `server/tests/fixtures/weekly-solo-rating-fixtures.json`.

This fixture is the shared answer key for the rating code in #124–#127. Every member and contest is synthetic. All the numbers below can be recomputed with a calculator from the JSON file alone. Results are rounded to 6 decimals, and recomputing from the rounded weights stays within `tolerance` (0.00001).

The fixture contains one chronology case (Steady) and one attendance case (Ana, Bo, Cy and Dee). It covers:

| Required by #122 | Where |
|---|---|
| Ages 0 / 10 / 20 with weights 1 / 0.5 / 0.25 | C21 / C11 / C01 (step 1) |
| An attended zero | Ana, C20 |
| An unexcused zero | Cy, C19 |
| A pass | Bo, C20 |
| A pre-join result | Ana, C18 |
| No history | Dee |

Settings are configuration version 1: half-life 10 contests, score baseline 8, importance regular 1.0 / long mock 1.5 / easy 0.5.

## Step 1: build the timeline (chronology case)

The input lists rounds out of order on purpose:
- **C07** arrives late, near the end of the list. It still goes between C06 and C08, because order follows `startsAt`, not import order.
- **U1** is unrated and **X1** is cancelled. Both are dropped and do not age anything.

That leaves 21 rated contests. Age `a` = the number of rated contests after it. Weight `w = 2^(-a/10)`, and effective weight = `w × c`.

| Contest | Kind | Age `a` | `w` | `c` | `w × c` |
|---|---|---|---|---|---|
| C01 | easy | **20** | **0.25** | 0.5 | 0.125 |
| C02 | regular | 19 | 0.267943 | 1 | 0.267943 |
| C03 | regular | 18 | 0.287175 | 1 | 0.287175 |
| C04 | regular | 17 | 0.307786 | 1 | 0.307786 |
| C05 | regular | 16 | 0.329877 | 1 | 0.329877 |
| C06 | regular | 15 | 0.353553 | 1 | 0.353553 |
| C07 (late import) | regular | 14 | 0.378929 | 1 | 0.378929 |
| C08 | regular | 13 | 0.406126 | 1 | 0.406126 |
| C09 | regular | 12 | 0.435275 | 1 | 0.435275 |
| C10 | regular | 11 | 0.466516 | 1 | 0.466516 |
| C11 | long mock, 10 problems | **10** | **0.5** | 1.5 | 0.75 |
| C12 | regular | 9 | 0.535887 | 1 | 0.535887 |
| C13 | regular | 8 | 0.574349 | 1 | 0.574349 |
| C14 | regular | 7 | 0.615572 | 1 | 0.615572 |
| C15 | regular | 6 | 0.659754 | 1 | 0.659754 |
| C16 | regular | 5 | 0.707107 | 1 | 0.707107 |
| C17 | regular | 4 | 0.757858 | 1 | 0.757858 |
| C18 | regular | 3 | 0.812252 | 1 | 0.812252 |
| C19 | regular | 2 | 0.870551 | 1 | 0.870551 |
| C20 | regular | 1 | 0.933033 | 1 | 0.933033 |
| C21 | regular | **0** | **1** | 1 | 1 |

## Step 2: score each contest

`score = 8 × solved ÷ valid problems`. No problems are removed in this fixture, so valid problems equal planned problems: 8, or 10 for C11.

## Step 3: each member

Rating = `Σ (w·c × score) ÷ Σ (w·c)` over counted rows. Free and excused rows are left out of both sums. Zeros stay in.

### Steady (chronology case)

Joined before C01 and attended all 21 contests. Steady solved 4 of 8 each week, and 5 of 10 in C11, so every score is 4.00.

- Denominator = `Σ w·c` over all 21 contests.
  - Without the easy and mock adjustments, the weights form a geometric series: `Σ 2^(-a/10)` for a = 0…20 equals `(1 − 2^-2.1) ÷ (1 − 2^-0.1) = 0.766742 ÷ 0.066967 = 11.449545`.
  - C01 counts half (−0.125) and C11 counts 1.5× (+0.25).
  - So the denominator is **11.574545**.
- Numerator = 4 × 11.574545 = **46.298179**.
- Rating = **4.000000**. A constant score must give exactly that score, whatever the weights.
- 21 attended, so not provisional.

### Ana (pre-join result, attended zero)

Joined at 00:00 on 10 May 2027, Bangladesh time. C18 started on 8 May, so **her C18 result (6 solved) is ignored**.

| Contest | Status | Score | `w·c` | `w·c × score` |
|---|---|---|---|---|
| C19 | attended, 3 of 8 | 3.00 | 0.870551 | 2.611653 |
| C20 | **attended zero**: submitted, nothing accepted | 0.00 | 0.933033 | 0 |
| C21 | attended, 5 of 8 | 5.00 | 1 | 5 |
| Sum | | | **2.803584** | **7.611653** |

Rating = 7.611653 ÷ 2.803584 = **2.714972**. Provisional: 3 attended.

### Bo (a pass)

Joined at the same time as Ana.

| Contest | Status | Score | `w·c` | `w·c × score` |
|---|---|---|---|---|
| C19 | attended, 4 of 8 | 4.00 | 0.870551 | 3.482204 |
| C20 | **free**: missed right after attending C19, with no other free miss in the last 19 | — | left out | left out |
| C21 | attended, 5 of 8 | 5.00 | 1 | 5 |
| Sum | | | **1.870551** | **8.482204** |

Rating = 8.482204 ÷ 1.870551 = **4.534602**. Provisional: 2 attended. C21 was attended, so the pass stays free.

### Cy (unexcused zero)

Joined at the same time as Ana.

| Contest | Status | Score | `w·c` | `w·c × score` |
|---|---|---|---|---|
| C19 | **zero**: missed before ever attending, so no pass applies | 0 | 0.870551 | 0 |
| C20 | attended, 6 of 8 | 6.00 | 0.933033 | 5.598198 |
| C21 | attended, 1 of 8 | 1.00 | 1 | 1 |
| Sum | | | **2.803584** | **6.598198** |

Rating = 6.598198 ÷ 2.803584 = **2.353487**. Provisional: 2 attended.

### Dee (no history)

Joined on 25 May 2027, so C21 is the only contest after joining. Dee had an **approved excuse** for it, so nothing is counted. The denominator is 0, the rating is null ("No rating yet") and there is no rank.

## Step 4: ranking

| Rank | Member | Rating | Provisional |
|---|---|---|---|
| 1 | Bo | 4.534602 | Yes |
| 2 | Steady | 4.000000 | No |
| 3 | Ana | 2.714972 | Yes |
| 4 | Cy | 2.353487 | Yes |
| — | Dee | No rating yet | — |

## How to use it

- #124–#127: load the JSON and compare your timeline order, ages, weights, statuses, sums, ratings and ranks against `expectedTimeline` and `expectedMembers`, within `tolerance`.
- Check: `node --test scripts/weekly-solo-rules-reference.test.mjs`. It recomputes every total from the fixture alone and runs the reference model on the fixture inputs.
