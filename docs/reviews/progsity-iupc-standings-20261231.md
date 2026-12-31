# Progsity IUPC standings review — 2026-12-31

Issue #112. Admins can import a Progsity contest by URL, save and reload it, publish it, and include it in the combined university standings. Progsity is stored as provider `progsity` next to `baps` and `toph`. Design: `docs/rsd/progsity-iupc-standings-20261231-rsd.md`.

The public Progsity API answered server-side requests without cookies or credentials. The adapter supports only public team ICPC contests, reads every standings page, and imports nothing unless the pages agree and the distinct entries match the reported total. "Re-sync with Live" no longer deletes the saved snapshot first: for every provider, it replaces the snapshot only after a complete, non-empty live board loads.

No migration or environment change is included. Before merge, a maintainer should confirm that `saved_standings` and `saved_contests` have no `provider` check constraint (query in the RSD, decision 4). Rollback is a revert.

## Reading order

1. `client/src/lib/data-sources/progsity.ts`: fixed host, slug validation, 30-second budget, one 429 retry, page consistency, dedupe by `entryId`, row and cell validation, mapping, frozen and in-progress flags, typed errors.
2. `client/src/lib/data-sources/contest-url.mjs`: Progsity hosts and locale-optional contest paths.
3. `client/src/lib/data-sources/unified.ts`: `progsity` provider; optional `solvedAtMinute`, `pending`, `frozen`, `inProgress`.
4. `client/src/actions/contest.ts`: live loading split out of `getContestStandings`; `getContestStandingsResult` returns the failure reason; `refreshSavedStandings` replaces a snapshot only after a successful load.
5. `client/src/lib/data-sources/providers.ts`: provider names, badges and source links.
6. Admin and public pages under `client/src/app/admin/contests` and `client/src/app/contests`: labels, filter, link box text, source link, `?` pending cells, freeze notice, specific import errors, and the safer re-sync.
7. Tests: `client/src/lib/data-sources/progsity.test.ts` and `contest-url.test.mjs`.

8. Verification scripts: `client/scripts/verify-progsity-live.mjs`, `client/scripts/progsity-standings-fixture.mjs` and `client/scripts/verify-progsity-standings-browser.mjs`.

## Validation

- `bun test client/src/lib/data-sources/`: 26 passed / 0 failed (12 new Progsity adapter tests, 9 existing BASPOJ tests, 5 URL tests). The adapter tests cover two pages, identical and changed duplicates, rows moving between pages, pages disagreeing on totals or freeze state, cell mapping, pending/frozen boards, an empty board, unsupported contests, 404, network failure, malformed data, a failure on page 2, 429 retry and give-up, invalid slugs, and non-team entries. Every request is checked for the fixed host, `redirect: 'error'` and no credentials.
- `node --test client/src/lib/data-sources/contest-url.test.mjs`: 5 passed / 0 failed, including Progsity locale, query and trailing-path forms, and lookalike, API-host, port and credential rejections.
- `bun client/scripts/verify-progsity-live.mjs`: a fresh unauthenticated read of `mu-cse-fest-2026-iupc` through the adapter matched both raw upstream pages. 105/105 teams and 1,155/1,155 cells matched on rank, team, institution, solved count, penalty, attempts, cell penalty and first solve, with 0 mismatches. 11 problems, 300 minutes, not frozen, ended. 45 ranked universities and 3 MIST rows after the existing custom ranking. Member names are not stored.
- Loopback browser check (`verify-progsity-standings-browser.mjs`): built app (`npm run build`, `next start`) against the in-memory saved-standings stand-in, with live Progsity reads. 24 passed / 0 failed. Evidence is in `progsity-iupc-standings-20261231-assets/` (10 screenshots and `results.json`):
  1. A lookalike domain is rejected. The Progsity URL with `/en` and `?tab=standings` opens `/admin/contests/progsity/mu-cse-fest-2026-iupc` (01, 02).
  2. The badge, source link, rank-1 team, institution, penalty and an `attempts/penalty` cell match Progsity (02).
  3. Save, reload, and a successful re-sync each replace the snapshot (03).
  4. A re-sync whose source fails ("Progsity could not find this contest") keeps the saved snapshot with its original timestamp (04).
  5. An unknown contest shows the specific reason (05).
  6. A frozen snapshot shows the notice and `?` pending cells (06).
  7. The admin filter and publish work (07). The public list keeps the BASPOJ and Toph badges (08). The public page and combined standings include Progsity (09).
  8. BASPOJ and Toph pages keep their links and `-tries` and `X` cells (10).
- `cd client && npx eslint` on all changed files and scripts: 0 errors, 0 warnings.
- `cd client && npm run build`: passed, including TypeScript and 46 static pages.
- `git diff --check`: passed.

## Not verified

- Hosted database writes, the real saved-standings server and Postgres (the browser check used an in-memory stand-in for `/saved-standings`, mirroring its request shapes and combined-universities algorithm).
- A frozen or running Progsity contest from the live API (covered by synthetic fixtures only; the captured contest had ended and was unfrozen).
- Production deployment.

## Pre-existing risk noted, not changed

`/saved-standings` mutation routes and the contest admin pages have no authentication check. Anyone who can reach the API could already save, delete or publish standings. The new re-sync action follows the same model, and only ever writes a validated live board. Adding authentication is a separate change.
