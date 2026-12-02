import type { TransactionSql } from "postgres";
import sql from "../db";
import { isEmailConfigured, sendEmail } from "../sendEmail";
import { excludeCombinedSignups, readVerificationSchema } from "./verificationSchema";

const notificationTypes = {
  signup: { label: "Account registration", tab: "users" },
  profile_change: { label: "Profile update", tab: "users" },
  cf: { label: "Codeforces verification", tab: "codeforces" },
  vjudge: { label: "VJudge verification", tab: "vjudge" },
} as const;

export type VerificationEmailKind = keyof typeof notificationTypes;

export async function enqueueVerificationEmail(tx: TransactionSql, kinds: VerificationEmailKind[], emailReady?: boolean) {
  if (!kinds.length || !(emailReady ?? (await readVerificationSchema(tx)).email_ready)) return;
  await tx`
    insert into public.verification_email_outbox (kinds) values (${kinds}::text[])
  `;
}

export async function enqueuePendingVerificationSummary(tx: TransactionSql, schema: Awaited<ReturnType<typeof readVerificationSchema>>) {
  const [pending] = await tx<Record<VerificationEmailKind, boolean>[]>`
    select
      exists (select 1 from users where granted is false and is_pre_enrolled is not true and account_review_origin = 'signup') as signup,
      exists (select 1 from users where granted is false and is_pre_enrolled is not true and account_review_origin = 'profile_change') as profile_change,
      exists (select 1 from users u where nullif(btrim(cf_id), '') is not null and cf_verified is not true
        and u.is_pre_enrolled is not true ${excludeCombinedSignups(tx, schema.signup_ready)}) as cf,
      exists (select 1 from users u where nullif(btrim(vjudge_id), '') is not null and vjudge_verified is not true
        and u.is_pre_enrolled is not true ${excludeCombinedSignups(tx, schema.signup_ready)}) as vjudge
  `;
  if (schema.handle_changes_ready) {
    const replacements = await tx<{ provider: "cf" | "vjudge" }[]>`select distinct provider from public.judge_handle_change_requests`;
    for (const { provider } of replacements) pending[provider] = true;
  }
  const recorded = await tx<{ kind: VerificationEmailKind }[]>`
    select distinct kind from public.verification_email_outbox cross join unnest(kinds) as kind
  `;
  const queuedKinds = new Set(recorded.map(({ kind }) => kind));
  const kinds = (Object.keys(notificationTypes) as VerificationEmailKind[]).filter((kind) => pending[kind] && !queuedKinds.has(kind));
  await enqueueVerificationEmail(tx, kinds, true);
}

function dashboardBase() {
  const fallback = "https://computerclub.mist.ac.bd/admin/dashboard";
  const configured = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_WEBSITE_URL;
  if (configured) {
    try {
      const url = new URL("/admin/dashboard", configured);
      if ((url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password) return url.href;
    } catch {
      // The canonical site is available as a fallback for invalid configuration.
    }
  }
  return fallback;
}

export async function sendQueuedVerificationEmails(deliver: typeof sendEmail = sendEmail) {
  const messages = await sql<{
    id: string;
    kinds: VerificationEmailKind[];
    attempts: number;
    notification_email: string;
  }[]>`
    with due as (
      select id from public.verification_email_outbox
      where next_attempt_at <= now()
      order by next_attempt_at, id
      limit 5 for update skip locked
    )
    update public.verification_email_outbox outbox
    set attempts = outbox.attempts + 1,
        next_attempt_at = now() + interval '2 minutes' * least(outbox.attempts + 1, 5)
    from due, public.verification_email_settings settings
    where outbox.id = due.id and settings.singleton and settings.notification_email is not null
    returning outbox.id, outbox.kinds, outbox.attempts, settings.notification_email
  `.catch((error) => {
    if (error?.code === "42P01") return [];
    throw error;
  });

  const dashboard = dashboardBase();
  await Promise.all(messages.map(async (message) => {
    const types = message.kinds.map((kind) => notificationTypes[kind]);
    const label = types.map((type) => type.label).join(", ");
    const links = types.map((type) => `${type.label}\n${dashboard}?tab=${type.tab}`).join("\n\n");
    const sent = await deliver(
      message.notification_email,
      `MCC verification pending · ${label}`,
      `Open the verification dashboard to review these requests.\n\n${links}`,
    ).catch(() => false);
    if (sent) {
      await sql`delete from public.verification_email_outbox where id = ${message.id} and attempts = ${message.attempts}`;
    }
  }));
}

export function startVerificationEmailWorker() {
  if (!isEmailConfigured()) return;
  let inFlight = false;
  setInterval(async () => {
    if (inFlight) return;
    inFlight = true;
    try {
      await sendQueuedVerificationEmails();
    } catch (error) {
      console.error("Verification email worker failed", (error as { code?: string }).code || "UNKNOWN");
    } finally {
      inFlight = false;
    }
  }, 10_000).unref();
}
