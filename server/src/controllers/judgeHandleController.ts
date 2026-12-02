import sql from "../db";
import {
  handleFields,
  isVerifiedHandleTaken,
  judgeHandleError,
  type JudgeProvider,
  lockJudgeHandle,
  normalizeJudgeHandle,
} from "../services/judgeHandleReview";
import { enqueueVerificationEmail } from "../services/verificationEmail";
import { excludeCombinedSignups, readVerificationSchema } from "../services/verificationSchema";
import { isAdminUser } from "../utils/isAdminUser";

export function judgeHandleController(provider: JudgeProvider) {
  const { handle, verified, label } = handleFields[provider];
  const handleColumn = sql(handle);
  const verifiedColumn = sql(verified);

  return {
    async submit(c: any) {
      const { id, email } = c.get("jwtPayload") || {};
      if (!id || !email) return c.json({ error: "Unauthorized" }, 401);
      const body = await c.req.json().catch(() => null);
      const pendingHandle = normalizeJudgeHandle(body?.[handle]);
      const error = judgeHandleError(provider, pendingHandle);
      if (error) return c.json({ error }, 400);

      try {
        const result = await sql.begin(async (tx) => {
          const schema = await readVerificationSchema(tx);
          const [current] = await tx`
            select id, ${handleColumn}, ${verifiedColumn} from users u
            where u.id = ${id} and u.email = ${email} and u.is_pre_enrolled is not true
              ${excludeCombinedSignups(tx, schema.signup_ready)}
            for update of u
          `;
          if (!current) return null;
          if (normalizeJudgeHandle(current[handle]).toLowerCase() === pendingHandle.toLowerCase()) return current;

          const [updated] = await tx`
            update users set ${handleColumn} = ${pendingHandle}, ${verifiedColumn} = false
            where id = ${id} returning id, ${handleColumn}, ${verifiedColumn}
          `;
          await enqueueVerificationEmail(tx, [provider], schema.email_ready);
          return updated;
        });
        if (!result) return c.json({ error: "Handle changes are available after your signup is reviewed" }, 403);
        return c.json({ result });
      } catch {
        return c.json({ error: `Unable to save your ${label}` }, 500);
      }
    },

    async pending(c: any) {
      try {
        if (!(await isAdminUser(c))) return c.json({ error: "Admin access required" }, 403);
        c.header("Cache-Control", "no-store");
        const { signup_ready } = await readVerificationSchema(sql);
        const result = await sql`
          select u.id, u.full_name, u.email, u.cf_id, u.cf_verified, u.vjudge_id, u.vjudge_verified
          from users u
          where nullif(btrim(${handleColumn}), '') is not null and ${verifiedColumn} is not true
            and u.is_pre_enrolled is not true
            ${excludeCombinedSignups(sql, signup_ready)}
          order by u.created_at desc, u.id
        `;
        return c.json({ result });
      } catch {
        return c.json({ error: "Unable to load verification requests" }, 500);
      }
    },

    async review(c: any) {
      try {
        if (!(await isAdminUser(c))) return c.json({ error: "Admin access required" }, 403);
        const body = await c.req.json().catch(() => null);
        const { user_id: userId, verified: approved, handle: expected } = body || {};
        if (!userId || typeof approved !== "boolean" || typeof expected !== "string" || !expected.trim()) {
          return c.json({ error: "The user ID, reviewed handle and decision are required" }, 400);
        }

        const outcome = await sql.begin(async (tx) => {
          const { signup_ready } = await readVerificationSchema(tx);
          const [current] = await tx`
            select id, ${handleColumn}, ${verifiedColumn} from users u
            where u.id = ${userId} and u.is_pre_enrolled is not true
              ${excludeCombinedSignups(tx, signup_ready)}
            for update of u
          `;
          if (!current || current[handle] !== expected || current[verified] === true) {
            return { error: "This request changed. Review the latest handle and try again.", code: "REVIEW_STALE" };
          }
          if (approved) {
            await lockJudgeHandle(tx, provider, expected);
            if (await isVerifiedHandleTaken(tx, provider, expected.trim(), userId)) {
              return { error: `This ${label} is already verified on another account.`, code: "HANDLE_TAKEN" };
            }
          }
          const [result] = await tx`
            update users set ${handleColumn} = ${approved ? expected : null}, ${verifiedColumn} = ${approved}
            where id = ${userId} returning id, ${handleColumn}, ${verifiedColumn}
          `;
          return { result };
        });
        return c.json(outcome, outcome.error ? 409 : 200);
      } catch {
        return c.json({ error: "Unable to update verification" }, 500);
      }
    },
  };
}
