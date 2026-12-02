# Admin verification implementation review

## Reading order

1. Apply the private application, recipient, and pending mail tables before deploying the matching application. [Migration](../sql/admin-verification-20261202.sql) · [Rollback](../sql/admin-verification-20261202-rollback.sql)
2. Account review registers and approves applications. Standalone verification handles existing member requests. Notifications commit with the request and are delivered by the worker. [Account review](../../server/src/controllers/authController.ts) · [Standalone verification](../../server/src/controllers/judgeHandleController.ts) · [Verification email](../../server/src/services/verificationEmail.ts)
3. Signup validates and submits the required handles. The dashboard and settings use the existing Next.js API proxy. Legacy queue URLs open their equivalent dashboard tabs. [Signup](../../client/src/app/signup/page.js) · [Dashboard](../../client/src/app/admin/dashboard/AdminDashboardClient.js) · [Email settings](../../client/src/app/admin/dashboard/VerificationEmailSettings.js)
4. The API and Chromium checks run with disposable fixtures. [API checks](../../server/scripts/verify-admin-verification.ts) · [Browser checks](../../client/scripts/verify-admin-verification-browser.mjs) · [Local guide](../features/admin-verification.md)

## Interface review

| Before | After | Why |
| --- | --- | --- |
| An approval reloaded every queue. | The affected row and count update in place, with the active tab and keyboard focus retained. | Admins can move on to the next request without losing context. |
| Account approval and judge verification required separate decisions for new members. | One dialog shows the student ID card and both profile links, with one approval action. | The admin can verify the full application together. |
| Pending requests were visible in the dashboard. | Email settings lets admins direct new-request notifications to a shared inbox. | Admins can open the relevant queue from the email. |

## Verification

- `bun run server/scripts/verify-admin-verification.ts` passed on disposable PostgreSQL 18.7. It checked admin-only email settings, private signup handles, classroom claims, both review routes, stale and concurrent decisions, global-form notifications, SMTP failure simulation, and mail retry and deduplication.
- `node client/scripts/verify-admin-verification-browser.mjs` passed in Chromium against the Next.js standalone build, real Hono handlers, and local image and email fixtures. It exercised a signup through the form, duplicate handle feedback with preserved uploads, one combined approval, legacy verification and rejection, and mail capture at the saved recipient. Codeforces verification triggered zero document navigations and zero queue refetches. The settings dialog returned focus correctly and fit at 375 px in dark mode with reduced motion. A separate 320 px forced-colors check confirmed visible keyboard focus and no horizontal page overflow.
- The migration could be reapplied, and its rollback was verified against both pending and empty review tables in disposable PostgreSQL. The existing `verify-global-form-profile-review.ts` regression passed 21 checks.
- An existing member used `/profile` to submit a replacement VJudge handle in Chromium. The page showed an inline error for an invalid input and a pending-verification status for the saved handle.
- `bun test` passed 143 tests with a loopback database. Targeted TypeScript checking passed for the verification controllers and services. `npm run lint` finished with zero errors and nine warnings in other client files. `npm run build` and the 18 PR convention tests passed.

Hosted PostgreSQL, live SMTP, real provider accounts, and production deployment remain rollout checks. The browser test collected messages through the worker's synthetic delivery function. The repository-wide server typecheck reports existing project configuration and unrelated source errors.

## Local setup follow-up

The first release reproduced the reported queue error on disposable PostgreSQL when `signup_handle_reviews` was absent. Legacy account and handle queries referenced that table, and new email writes also blocked legacy submissions. The dashboard now keeps existing requests available during setup and shows a migration message for combined signup and email. The command run from `server/` uses the same database environment as the API. [Local guide](../features/admin-verification.md) · [Bun environment loading](https://bun.sh/docs/runtime/environment-variables)

- `bun run server/scripts/verify-admin-verification.ts` passed before and after running the migration command. It checked legacy account, Codeforces, and VJudge decisions, global form submissions, safe signup failure, and email setup feedback on the old schema.
- Chromium verified that a legacy Codeforces decision worked while the setup banner was visible. After `bun run verification:db --apply`, the same page saved email settings on retry and cleared the setup banner on refresh. The runner also detected the missing migration using only a synthetic `.env.local`.
- `node client/scripts/verify-admin-verification-browser.mjs` passed again after migration. A separate Chromium check stopped the synthetic API and verified that the dashboard showed a backend connection error while keeping the last successful queue visible.
- The 143 Bun tests, client lint and build, and targeted TypeScript check passed again. The hosted project remained outside the test setup.
