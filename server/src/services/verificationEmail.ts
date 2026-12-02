import type { TransactionSql } from "postgres";
import sql from "../db";
import { isEmailConfigured, sendEmail } from "../sendEmail";
import { readVerificationSchema } from "./verificationSchema";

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
    insert into public.verification_email_outbox (kinds)
    select ${kinds}::text[] from public.verification_email_settings
    where singleton and notification_email is not null
    for share
  `;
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

  const site = process.env.APP_BASE_URL || process.env.NEXT_PUBLIC_WEBSITE_URL || process.env.CLIENT_URL || "https://computerclub.mist.ac.bd";
  await Promise.all(messages.map(async (message) => {
    const types = message.kinds.map((kind) => notificationTypes[kind]);
    const label = types.map((type) => type.label).join(", ");
    const dashboard = new URL("/admin/dashboard", site);
    dashboard.searchParams.set("tab", types[0].tab);
    const sent = await deliver(
      message.notification_email,
      `MCC verification pending · ${label}`,
      `New requests awaiting review\n${types.map((type) => `• ${type.label}`).join("\n")}\n\nReview the queue at ${dashboard.href}`,
    ).catch(() => false);
    if (sent || message.attempts >= 5) {
      await sql`delete from public.verification_email_outbox where id = ${message.id} and attempts = ${message.attempts}`;
      if (!sent) console.error("Verification notification exhausted its delivery attempts");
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
