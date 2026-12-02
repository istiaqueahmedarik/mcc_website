# Admin verification

Open `/admin/dashboard` to review account registrations and profile updates. Signup requires a Codeforces handle and a VJudge username. Open **Review** to see the MIST ID card and both provider profiles, then choose **Approve account and handles** to activate the account and verify the two handles together. Earlier applications can still be approved on their own. Existing members can submit handles from their profile and admins can review them in the Codeforces and VJudge tabs.

Use **Email settings** to save one shared notification recipient. Save an empty field to turn off queue email. New requests are recorded with the application or profile update. The server sends links to the corresponding queue and retries delivery up to five times. Provide the existing `EMAIL_USER` and `EMAIL_PASS` on the backend for Gmail SMTP delivery. Set `APP_BASE_URL` to the public frontend origin to control the link in each email.

## Run with your local development database

Use the regular server and client environment setup from `.env.example`. The backend needs `DATABASE_URL` and `SECRET`. Signup image upload also needs the client's Supabase storage URL and anon key.

1. From `server/`, install the dependencies and check the API's database. Bun loads the same environment files as `bun run dev`, including `server/.env.local`. The check reports whether the target is local or remote and identifies missing migrations.

   ```bash
   cd server
   bun install --frozen-lockfile
   bun run verification:db --check
   ```

2. If setup is required, apply `verification:db --apply` from the same directory. It runs `docs/sql/admin-verification-20261202.sql` against the configured `DATABASE_URL`. Set that variable to the intended development database before applying it. The classroom pre-enrollment and global admin forms migrations must already be present.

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

If the dashboard shows **Verification setup required**, existing requests can still be processed. Run the database check above and apply any missing migration. Use **Refresh** on the dashboard or **Try again** in Email settings after the check reports the schema is ready.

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

Sign in at `http://127.0.0.1:55449/login` as `admin@verification.invalid` with `verification-qa-password`. The dashboard has requests in each tab. Save a `.invalid` recipient, submit a synthetic signup from a private window, and open `http://127.0.0.1:55450/qa/inbox` to collect the pending email. The fixture captures mail and image uploads on loopback.

Run `node client/scripts/verify-admin-verification-browser.mjs` from the root for the automated browser check. It uses Playwright with Chromium and accepts `PLAYWRIGHT_MODULE` as the full path to a locally installed Playwright module. Run it against a freshly seeded fixture. Stop the fixture and Next.js with Ctrl-C and stop the temporary PostgreSQL server with `pg_ctl -D "$qa_dir/postgres" -m fast stop`.

## Deploy and roll back

Apply `docs/sql/admin-verification-20261202.sql` before merging the application change. The tables use RLS and have no grants for browser roles. Configure the recipient after the updated application starts. Requests already pending when email is enabled stay in their queues.

Before restoring the preceding application version, resolve pending combined signups and clear the recipient in the updated application. For an urgent rollback with combined signups in the queue, keep the tables and pause account decisions until the updated application is available. Apply `docs/sql/admin-verification-20261202-rollback.sql` after the application rollback and once the guarded tables are empty. Accounts that were already approved keep their handles and verification flags.
