# Admin verification

Open `/admin/dashboard` to review account registrations and profile updates. Signup requires a Codeforces handle and a VJudge username. Open **Review** to see the MIST ID card and both provider profiles, then choose **Approve account and handles** to activate the account and verify the two handles together. Earlier applications can still be approved on their own. If the applicant has a classroom enrollment or a pending classroom link, the rejection action keeps the application and classroom records. Existing members can submit handles from their profile and admins can review them in the Codeforces and VJudge tabs. A verified handle stays active until the admin approves its replacement. Rejecting a name change restores the previous name and keeps the account.

In the admin's own `/profile`, use **Verification email settings** to save one shared inbox for every new account registration, profile name review, Codeforces request, and VJudge request. A form that creates several requests produces one email with a link for each category. Enabling email also adds a summary of waiting categories that have no queued alert. Clearing the recipient pauses delivery and preserves alerts. The server retries failures with increasing delays capped at ten minutes and removes an alert after SMTP accepts it. Use the backend's `EMAIL_USER` and `EMAIL_PASS` for Gmail delivery and set `APP_BASE_URL` to the public frontend origin when a custom link is needed.

## Run with your local development database

Use the regular server and client environment setup from `.env.example`. The backend needs `DATABASE_URL` and `SECRET`. Signup image upload also needs the client's Supabase storage URL and anon key.

1. From `server/`, install the dependencies and check the API's database. Bun loads the same environment files as `bun run dev`, including `server/.env.local`. The check reports whether the target is local or remote and identifies missing migrations.

   ```bash
   cd server
   bun install --frozen-lockfile
   bun run verification:db --check
   ```

2. If setup is required, run `verification:db --apply` from the same directory against the intended development database. It applies the two verification migrations in order. The classroom pre-enrollment, global admin forms, and global form response deletion migrations must already be in place for the full flow.

   ```bash
   bun run verification:db --apply
   bun run dev
   ```

3. Start Next.js in another terminal using the local API.

   ```bash
   cd client
   npm ci
   SERVER_URL=http://127.0.0.1:5000 npm run dev
   ```

   Use `http://localhost:3000/signup` to submit and `http://localhost:3000/admin/dashboard` to review with a development admin account.

If the dashboard shows **Verification setup required**, existing requests can still be processed. Run the database check above and apply any missing migration. Use **Refresh** on the dashboard or **Try again** in the profile settings after the check reports the schema is ready.

## Try the flow with synthetic accounts and a captured inbox

From the repository root, run `(cd server && bun install --frozen-lockfile)` once, then start a disposable PostgreSQL cluster with the commands below. Run the `bun` command with `--serve` for manual or browser QA. Omit the flag to test the API before and after migration. Add `--before-migration` to `--serve` to inspect the dashboard's setup state. Start each mode with a fresh `verification_test` database.

```bash
qa_dir=$(mktemp -d)
initdb -D "$qa_dir/postgres" -A trust -U postgres --no-locale
pg_ctl -D "$qa_dir/postgres" -o "-h 127.0.0.1 -p 55448 -k $qa_dir" -l "$qa_dir/postgres.log" -w start
createdb -h 127.0.0.1 -p 55448 -U postgres verification_test
DATABASE_URL=postgres://postgres@127.0.0.1:55448/verification_test bun run server/scripts/verify-admin-verification.ts --serve
```

Run Next.js in a second terminal.

```bash
cd client
npm ci
SERVER_URL=http://127.0.0.1:55450 NEXT_PUBLIC_SERVER_URL=http://127.0.0.1:55450 \
  SUPABASE_URL=http://127.0.0.1:55450 SUPABASE_ANON_KEY=synthetic-key \
  NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:55450 NEXT_PUBLIC_SUPABASE_ANON_KEY=synthetic-key \
  npm run dev -- --hostname 127.0.0.1 --port 55449
```

Sign in at `http://127.0.0.1:55449/login` as `admin@verification.invalid` with `verification-qa-password`. The dashboard has requests in each tab and its **Email settings** link opens the admin profile. Save a `.invalid` recipient, submit a synthetic signup from a private window, and open `http://127.0.0.1:55450/qa/inbox` to collect the pending email. The fixture captures mail and image uploads on loopback.

Run `node client/scripts/verify-admin-verification-browser.mjs` from the root for the automated browser check. It uses Playwright with Chromium and accepts `PLAYWRIGHT_MODULE` as the full path to a locally installed Playwright module. Run it against a freshly seeded fixture. Stop the fixture and Next.js with Ctrl-C and stop the temporary PostgreSQL server with `pg_ctl -D "$qa_dir/postgres" -m fast stop`.

## Deploy and roll back

Apply `docs/sql/admin-verification-20261202.sql` followed by `docs/sql/admin-verification-handle-changes-20261202.sql` before merging the application change. These migrations add private tables and preserve existing account, profile review, handle, and form rows. Configure the recipient after the updated application starts.

Before rolling back, resolve pending combined signups and handle replacements in the updated app. Deliver pending alerts before clearing the recipient. After rolling back the app, run `docs/sql/admin-verification-handle-changes-20261202-rollback.sql` before `docs/sql/admin-verification-20261202-rollback.sql` if the tables need to be removed. Both scripts protect outstanding work. Leaving the additive tables in place keeps unresolved requests and alerts available when the updated app returns.
