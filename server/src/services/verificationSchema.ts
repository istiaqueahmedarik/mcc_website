import type { Sql, TransactionSql } from "postgres";

type Database = Sql | TransactionSql;

export const verificationSetupRequired = {
  code: "VERIFICATION_SETUP_REQUIRED",
  error: "Apply the admin verification database migration and try again.",
};

export async function readVerificationSchema(db: Database) {
  const [state] = await db<{ signup_ready: boolean; email_ready: boolean; handle_changes_ready: boolean }[]>`
    select to_regclass('public.signup_handle_reviews') is not null as signup_ready,
      to_regclass('public.verification_email_settings') is not null
        and to_regclass('public.verification_email_outbox') is not null as email_ready,
      to_regclass('public.judge_handle_change_requests') is not null as handle_changes_ready
  `;
  return state;
}

export async function supportsStandaloneProfileReviews(db: Database) {
  const [row] = await db<{ supported: boolean }[]>`
    select exists (
      select 1 from pg_attribute
      where attrelid = to_regclass('public.global_form_profile_reviews')
        and attname = 'response_id' and not attnotnull and not attisdropped
    ) as supported
  `;
  return row.supported;
}

export function excludeCombinedSignups(db: Database, signupReady: boolean) {
  return signupReady
    ? db`and not exists (select 1 from public.signup_handle_reviews r where r.user_id = u.id)`
    : db``;
}
