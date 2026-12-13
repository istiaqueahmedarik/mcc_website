/** Manual schema check and migration using the same DATABASE_URL as Bun's API. */
import postgres from "postgres";
import { readVerificationSchema, supportsStandaloneProfileReviews } from "../src/services/verificationSchema";

async function run(mode: "--check" | "--apply") {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("Set DATABASE_URL in the server's environment first.");
    return false;
  }

  const db = postgres(connectionString, { max: 1, prepare: false, connect_timeout: 10, onnotice: () => {} });
  try {
    const hostname = new URL(connectionString).hostname;
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(hostname);
    console.log(`Checking the configured ${local ? "local" : "remote"} database.`);

    const [baseline] = await db`
      select to_regclass('public.users') is not null as users_ready,
        to_regclass('public.classroom_students') is not null and exists (
          select 1 from pg_attribute where attrelid = to_regclass('public.users')
            and attname = 'is_pre_enrolled' and not attisdropped
        ) as classroom_ready,
        to_regclass('public.global_form_profile_reviews') is not null and exists (
          select 1 from pg_attribute where attrelid = to_regclass('public.users')
            and attname = 'account_review_origin' and not attisdropped
        ) as forms_ready
    `;
    if (!baseline.users_ready) console.error("The users table is missing. Use a database with the MCC application schema.");
    else if (!baseline.classroom_ready) console.error("Apply docs/sql/trainer-student-thread-instant-realtime-20260802.sql first.");
    else if (!baseline.forms_ready) console.error("Apply docs/sql/global-admin-forms-20261115.sql first.");
    if (!baseline.users_ready || !baseline.classroom_ready || !baseline.forms_ready) return false;

    let schema = await readVerificationSchema(db);
    if (mode === "--apply" && (!schema.signup_ready || !schema.email_ready)) {
      const migration = Bun.file(new URL("../../docs/sql/admin-verification-20261202.sql", import.meta.url));
      await db.unsafe(await migration.text()).simple();
      schema = await readVerificationSchema(db);
    }
    if (mode === "--apply" && schema.signup_ready && schema.email_ready && !schema.handle_changes_ready) {
      const migration = Bun.file(new URL("../../docs/sql/admin-verification-handle-changes-20261202.sql", import.meta.url));
      await db.unsafe(await migration.text()).simple();
      schema = await readVerificationSchema(db);
    }
    if (!schema.signup_ready || !schema.email_ready || !schema.handle_changes_ready) {
      console.error("The admin verification migration is required. Run bun run verification:db --apply against the intended database.");
      return false;
    }
    if (!(await supportsStandaloneProfileReviews(db))) {
      console.error("Apply docs/sql/global-form-response-deletion-20261121.sql to enable standalone profile name reviews.");
      return false;
    }
    console.log("Admin verification database schema is ready.");
    return true;
  } finally {
    await db.end();
  }
}

const mode = process.argv[2] || "--check";
if (process.argv.length > 3 || (mode !== "--check" && mode !== "--apply")) {
  console.error("Usage: bun run verification:db [--check | --apply]");
  process.exitCode = 2;
} else {
  try {
    process.exitCode = (await run(mode)) ? 0 : 1;
  } catch (error) {
    const code = (error as { code?: string })?.code || "UNKNOWN";
    console.error(`Verification database setup failed (${code}). Check the database connection and role.`);
    process.exitCode = 1;
  }
}
