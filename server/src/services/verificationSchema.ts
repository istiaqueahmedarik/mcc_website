import type { Sql, TransactionSql } from "postgres";

type Database = Sql | TransactionSql;

export const verificationSetupRequired = {
  code: "VERIFICATION_SETUP_REQUIRED",
  error: "Apply the admin verification database migration and try again.",
};

export async function readVerificationSchema(db: Database) {
  const [state] = await db<{ signup_ready: boolean; email_ready: boolean }[]>`
    select to_regclass('public.signup_handle_reviews') is not null as signup_ready,
      to_regclass('public.verification_email_settings') is not null
        and to_regclass('public.verification_email_outbox') is not null as email_ready
  `;
  return state;
}

export function excludeCombinedSignups(db: Database, signupReady: boolean) {
  return signupReady
    ? db`and not exists (select 1 from public.signup_handle_reviews r where r.user_id = u.id)`
    : db``;
}
