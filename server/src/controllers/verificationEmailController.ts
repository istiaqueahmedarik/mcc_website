import type { Context } from "hono";
import sql from "../db";
import { isEmailConfigured } from "../sendEmail";
import { enqueuePendingVerificationSummary } from "../services/verificationEmail";
import { readVerificationSchema, verificationSetupRequired } from "../services/verificationSchema";
import { isAdminUser } from "../utils/isAdminUser";

const emailPattern = /^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;

function emailSettings(notification_email: string | null) {
  return { notification_email, sender_configured: isEmailConfigured() };
}

export async function getVerificationEmailSettings(c: Context) {
  try {
    if (!(await isAdminUser(c))) return c.json({ error: "Admin access required" }, 403);
    c.header("Cache-Control", "no-store");
    if (!(await readVerificationSchema(sql)).email_ready) return c.json(verificationSetupRequired, 503);
    const [settings] = await sql`select notification_email from public.verification_email_settings where singleton`;
    return c.json(emailSettings(settings?.notification_email ?? null));
  } catch {
    return c.json({ error: "Unable to load email settings" }, 500);
  }
}

export async function updateVerificationEmailSettings(c: Context) {
  try {
    if (!(await isAdminUser(c))) return c.json({ error: "Admin access required" }, 403);
    c.header("Cache-Control", "no-store");
    const schema = await readVerificationSchema(sql);
    if (!schema.email_ready) return c.json(verificationSetupRequired, 503);
    const body = await c.req.json().catch(() => null);
    const input = body?.notification_email;
    if (input !== null && typeof input !== "string") {
      return c.json({ error: "Enter one email address, or leave the field blank" }, 400);
    }
    const email = input?.trim() || null;
    if (email && (email.length > 254 || !emailPattern.test(email))) {
      return c.json({ error: "Enter a valid email address" }, 400);
    }
    await sql.begin(async (tx) => {
      await tx`insert into public.verification_email_settings (singleton) values (true) on conflict (singleton) do nothing`;
      const [previous] = await tx`select notification_email from public.verification_email_settings where singleton for update`;
      await tx`
        update public.verification_email_settings set notification_email = ${email}, updated_at = now() where singleton
      `;
      if (email && !previous.notification_email) await enqueuePendingVerificationSummary(tx, schema);
    });
    return c.json(emailSettings(email));
  } catch {
    return c.json({ error: "Unable to save email settings" }, 500);
  }
}
