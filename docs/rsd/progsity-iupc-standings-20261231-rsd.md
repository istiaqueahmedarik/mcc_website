# Progsity IUPC Standings Import

Issue: #112. Status: proposed for maintainer review in the pull request.

## Goal and delivery boundary

Admins can import a Progsity contest by URL, check its standings, save and publish them, and include them in the combined university standings. BASPOJ (`baps`) and Toph keep working as before. Classroom and global contest-report providers (#111) and automatic Progsity contest discovery are out of scope.

## Current behavior (verified in code)

- `client/src/lib/data-sources/contest-url.mjs` recognizes only BASPOJ and Toph links.
- `client/src/lib/data-sources/baps.ts` and `toph.ts` convert upstream standings into `UnifiedStandingsResponse` (`unified.ts`). `processCustomRanks` assigns MCC display ranks: MIST teams get `-`, and only the first team of each university is ranked.
- `client/src/actions/contest.ts` reads a saved snapshot first. Without one, it fetches live standings, applies university aliases and the team blacklist, and returns them unsaved.
- The admin "Re-sync with Live" button deletes the saved snapshot before any live fetch. If the live source then fails, the saved snapshot is already gone.
- `server/src/routes/savedStandingsRoute.ts` stores `provider` and `slug` as given and stores the standings JSON unchanged. No repository migration defines `saved_standings` or `saved_contests`, so a database check constraint on `provider` cannot be ruled out from the code.

## Upstream access (verified 31 December 2026)

Fresh server-side requests without cookies or an Authorization header returned HTTP 200 JSON:

| Request | Result for `mu-cse-fest-2026-iupc` |
| --- | --- |
| `GET https://api.progsity.io/v1/contests/{slug}` | `data.contest` with `_id`, `slug`, `title_en`, `startAt`, `endAt`, `visibility: public`, `participation: team`, `scoringFormat: icpc`, and 11 problems with `letter` and `title_en` |
| `GET .../standings?view=auto&page=1` | 100 rows, `total: 105`, `totalPages: 2`, `limit: 100`, `frozen: false` |
| `GET .../standings?view=auto&page=2` | 5 rows with the same totals; 105 distinct `entryId` values |

In the captured board, every solved cell satisfied `penaltyMinutes = solvedAtMinute + 20 × (attempts − 1)`. So `attempts` includes the accepted submission, and cell penalty already includes the solve time. The sum of solved-cell penalties equals each row's `penaltyMinutes`, and solved cells equal `solved`. Tied teams share a rank. Six hidden guest entries are excluded by `view=auto` and are not counted in `total`.

## Requirements

### R1. URL recognition

- Accept `progsity.io` and `www.progsity.io` over HTTPS or HTTP, with or without a locale segment (`/en/contests/{slug}`, `/bn/contests/{slug}`, `/contests/{slug}`), any trailing path, and any query (`?tab=standings`).
- Reject lookalike domains, credentials, ports, other paths and invalid slugs, as for BASPOJ and Toph.

### R2. Fetching

- Use only the fixed host `https://api.progsity.io`, a validated slug (`[A-Za-z0-9_-]{1,100}`), no credentials, and `view=auto`, so MCC sees what the public board shows.
- Fetch the metadata, then standings pages one at a time. Cap at 50 pages and 30 seconds for the whole operation. Never follow redirects.
- On HTTP 429, wait up to 5 seconds (honoring `Retry-After`) and retry that request once. Otherwise report "rate limited".

### R3. Supported contests

Import only contests with `visibility: public`, `participation: team` and `scoringFormat: icpc`. Others are refused with a clear message.

### R4. Completeness (never accept a partial board)

- Every page must report the same `total`, `totalPages` and `limit`, its own page number, and the requested contest slug.
- Rows are deduplicated by `entryId`. The number of distinct entries must equal `total`. If rows move between pages while fetching, the import fails instead of saving a board with a missing or duplicated team.
- Every row and cell must have the expected types. Cell letters must match the problem list.
- An empty board (`total: 0`) is reported as "no standings yet", not returned as data.

### R5. Mapping

| Progsity | MCC |
| --- | --- |
| `contest._id`, `slug`, `title_en`, `startAt`, `endAt` | contest `id`, `slug`, `title`, `startsAt`, `durationMinutes` (timestamp difference), provider `progsity` |
| `rank`, `name`, `identity.institution` | `originalRank` (source rank, ties kept), `teamName`, `institution` |
| `solved`, `penaltyMinutes` | `score`, `penalty` |
| `problems[].letter`, `solvedCount`, `attemptedCount` | problem `label`, `solvedBy`, `attemptedBy`; `title` from metadata `title_en` by letter, else `Problem X` |
| `cells[]`: `solved`, `attempts`, `penaltyMinutes`, `firstSolve`, `solvedAtMinute`, `pending` | `solved`, `tries` (includes the accepted run, as Toph and BASPOJ do), `penalty` (0 when unsolved), `firstSolved`, `solvedAtMinute`, `pending` |

- Team member names are not stored.
- Only `entryType: team` rows are ranked. Any other entry type that the public board shows is left out.
- Display ranks come from the existing `processCustomRanks`, after all pages are assembled. Aliases, blacklist and MIST rules then apply exactly as for BASPOJ and Toph.

### R6. Frozen and running contests

- When Progsity reports `frozen: true`, the response is marked frozen. Unsolved cells with pending submissions show `?`. The admin page explains that results may change after the freeze.
- A contest that has not ended yet is marked in progress, with the same notice.
- Admins may still save; the notice makes the risk visible.

### R7. Admin errors

The admin standings page shows the specific reason a Progsity import failed: not found, unsupported contest, rate limited, unavailable, malformed, incomplete, or empty.

### R8. A failed refresh keeps the saved snapshot (all providers)

"Re-sync with Live" now fetches live standings first. It replaces the saved snapshot only when the fetch succeeds and has at least one team. Otherwise it keeps the saved snapshot and shows the reason. The published flag and registration fee stay unchanged because the save only updates the standings, title, start time and duration.

### R9. Labels and links

- Provider badges, admin filter, URL input help text, the source link ("view the original standings on Progsity") and combined-standings column labels include Progsity.
- BASPOJ and Toph labels stay the same.

## Decisions requiring approval

1. Only public team ICPC contests are supported (R3).
2. Saving a frozen or running board is allowed with a visible notice (R6).
3. Re-sync now replaces the saved copy directly instead of clearing it first, for all providers (R8). This removes the risk of losing a snapshot. An admin no longer sees the live board unsaved before it replaces the saved one.
4. No migration is included. Before merge, a maintainer should confirm that `saved_standings` and `saved_contests` have no check constraint on `provider`:
   `select conrelid::regclass, conname, pg_get_constraintdef(oid) from pg_constraint where conrelid in ('public.saved_standings'::regclass, 'public.saved_contests'::regclass) and contype = 'c';`
   If one lists only `baps` and `toph`, it must allow `progsity` before merge.

## Existing code and why it matters

- `baps.ts`: the model for bounded, validated, complete paging.
- `unified.ts`: shared contract; new fields are optional, so stored BASPOJ and Toph snapshots are unaffected.
- `actions/contest.ts`: provider dispatch, aliases and blacklist; the new refresh action reuses the same live path.
- `savedStandingsRoute.ts`: unchanged; it already stores any provider string and recomputes combined university standings from saved data.

## Verification plan

- Synthetic tests for the adapter and URL parser: two pages, duplicates, rows moving between pages, cell conversion, pending and frozen boards, empty board, unsupported contest, 404, 429 retry, failure on page 2, and malformed data.
- Existing BASPOJ and URL tests still pass.
- A direct adapter read of the real board, compared with the raw upstream pages.
- Loopback browser check against a local fixture server: import by URL, save, reload, re-sync failure keeps the snapshot, publish, combined standings, and BASPOJ/Toph regression.
- `npm run lint` and `npm run build`.

## Rollout

No environment changes. No migration is expected (see decision 4). Rollback is a revert of this change; saved Progsity snapshots stay in the database but stop being labelled until re-added.

## Acceptance summary

| Issue criterion | Covered by |
| --- | --- |
| RSD defines access, supported contests, refresh/snapshot and frozen rules | This document (R2, R3, R6, R8) |
| Import URL, fetch every page, save, reload, publish with label and link | R1, R2, R4, R9; browser check |
| Compare rank, team, institution, solved, penalty and cells with Progsity | Direct adapter comparison against both upstream pages |
| Alias, blacklist, MIST and combined rules after all pages; BASPOJ/Toph regressions | R5; existing tests and browser check |
| Synthetic tests for URLs, paging, dedupe, cells, pending/frozen, empty, page-2 failure; incomplete refresh keeps the snapshot | Adapter tests and R8 check |
