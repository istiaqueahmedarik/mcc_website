# BAPS contest fetch compatibility review — 2026-12-19

The existing BAPS fetcher used `https://baps.amarbari.net/api/judge/`, which returned HTTP 403 during this investigation. The public BAPS site now uses `https://api.bapsoj.org/api/judge/` with the same contest and standings JSON field names. The supplied `icpc-onsite-2026` contest is ID 65, with 286 teams across two pages and 11 problems. Its duration is 5 hours, which must be normalized to 300 minutes for the unified contest contract.

This is a bounded provider compatibility bugfix. Preserve the existing normalized standings model, university grouping/custom ranks, saved snapshots and saved-list behavior. Support the current host first with the previous host retained as a fallback; never combine pages from different hosts or accept incomplete standings. Accept both public contest URL domains through exact hostname parsing.

No schema, environment or deployment changes are required. Rollback consists of reverting this focused change; the old API host was unavailable during investigation, so reverting may restore the fetch failure.

Public unauthenticated upstream reads are distinct from synthetic fixture tests. No production database writes, authenticated application browser QA, or deployment have been performed.

## Reading order

1. `client/src/lib/data-sources/baps.ts`: current API followed by full-operation legacy fallback, minute normalization, validated complete paging and bounded requests.
2. `client/src/lib/data-sources/contest-url.mjs`: exact provider hostname and contest-path parsing.
3. `client/src/app/admin/contests/ContestsClient.tsx`: reuse the parser without changing interface structure or interaction.
4. `client/src/lib/data-sources/baps.test.ts` and `contest-url.test.mjs`: synthetic regressions for both origins, pagination failure, empty lists, original custom ranks and both URL formats.

## Validation

- Before the fix, `bun test client/src/lib/data-sources/baps.test.ts` reproduced the old-host failure (2 failed / 4 passed).
- After the fix, `bun test client/src/lib/data-sources/baps.test.ts`: 9 passed / 0 failed.
- `node --test client/src/lib/data-sources/contest-url.test.mjs`: 3 passed / 0 failed.
- `bun /tmp/mcc-baps-live-check.ts`: fresh unauthenticated calls through the actual adapter returned 25 contests, and the supplied contest returned all 286 distinct original ranks, 11 problems and 300 minutes. Counts include grouped `skippedTeams`, preserving existing custom ranking behavior.
- `git diff --check`: passed.
- `cd client && npm run lint`: passed with 0 errors and 9 existing warnings in unrelated files.
- `cd client && npm run build`: passed, including compilation, TypeScript validation, 46 static pages and output traces.

The old host was unavailable live; its success and fallback behavior were verified with synthetic fixtures. No hosted database, authenticated application browser flow, production deployment, or persisted snapshot refresh was verified. Existing saved snapshots and deliberately saved contest lists remain authoritative until explicitly refreshed through their existing controls.
