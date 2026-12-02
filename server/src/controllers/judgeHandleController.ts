import sql from "../db";
import type { TransactionSql } from "postgres";
import {
  handleFields,
  isVerifiedHandleTaken,
  judgeHandleError,
  type JudgeProvider,
  lockJudgeHandle,
  normalizeJudgeHandle,
} from "../services/judgeHandleReview";
import { enqueueVerificationEmail } from "../services/verificationEmail";
import { excludeCombinedSignups, readVerificationSchema, verificationSetupRequired } from "../services/verificationSchema";
import { isAdminUser } from "../utils/isAdminUser";

export function judgeHandleController(provider: JudgeProvider) {
  const { handle, verified, label } = handleFields[provider];
  const handleColumn = sql(handle);
  const verifiedColumn = sql(verified);

  async function readProposal(tx: TransactionSql, userId: string) {
    const [proposal] = await tx`
      select handle from public.judge_handle_change_requests where user_id = ${userId} and provider = ${provider}
    `;
    return proposal;
  }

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
          if (!current) return { result: null };
          const matchesCurrent = normalizeJudgeHandle(current[handle]).toLowerCase() === pendingHandle.toLowerCase();
          const proposal = schema.handle_changes_ready ? await readProposal(tx, id) : null;
          if (matchesCurrent) {
            if (proposal) await tx`delete from public.judge_handle_change_requests where user_id = ${id} and provider = ${provider}`;
            return { result: current };
          }
          if (proposal?.handle.toLowerCase() === pendingHandle.toLowerCase()) return { result: current, pending_handle: proposal.handle };
          if (proposal || (current[verified] === true && current[handle])) {
            if (!schema.handle_changes_ready) return verificationSetupRequired;
            await tx`
              insert into public.judge_handle_change_requests (user_id, provider, handle)
              values (${id}, ${provider}, ${pendingHandle})
              on conflict (user_id, provider) do update set handle = excluded.handle, submitted_at = now()
            `;
            await enqueueVerificationEmail(tx, [provider], schema.email_ready);
            return { result: current, pending_handle: pendingHandle };
          }

          const [updated] = await tx`
            update users set ${handleColumn} = ${pendingHandle}, ${verifiedColumn} = false
            where id = ${id} returning id, ${handleColumn}, ${verifiedColumn}
          `;
          await enqueueVerificationEmail(tx, [provider], schema.email_ready);
          return { result: updated };
        });
        if ("error" in result) return c.json(result, 503);
        if (!result.result) return c.json({ error: "Handle changes are available after your signup is reviewed" }, 403);
        return c.json(result);
      } catch {
        return c.json({ error: `Unable to save your ${label}` }, 500);
      }
    },

    async pending(c: any) {
      try {
        if (!(await isAdminUser(c))) return c.json({ error: "Admin access required" }, 403);
        c.header("Cache-Control", "no-store");
        const schema = await readVerificationSchema(sql);
        const proposal = schema.handle_changes_ready ? sql`change.handle` : sql`null::text`;
        const proposalJoin = schema.handle_changes_ready
          ? sql`left join public.judge_handle_change_requests change on change.user_id = u.id and change.provider = ${provider}`
          : sql``;
        const rows = await sql`
          select u.id, u.full_name, u.email, u.cf_id, u.cf_verified, u.vjudge_id, u.vjudge_verified, ${proposal} as replacement
          from users u
          ${proposalJoin}
          where (${proposal} is not null or (nullif(btrim(${handleColumn}), '') is not null and ${verifiedColumn} is not true))
            and u.is_pre_enrolled is not true
            ${excludeCombinedSignups(sql, schema.signup_ready)}
          order by u.created_at desc, u.id
        `;
        const result = rows.map(({ replacement, ...user }) => ({
          ...user,
          [handle]: replacement ?? user[handle],
          [verified]: replacement ? false : user[verified],
          replacement: Boolean(replacement),
        }));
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
          const schema = await readVerificationSchema(tx);
          const [current] = await tx`
            select id, ${handleColumn}, ${verifiedColumn} from users u
            where u.id = ${userId} and u.is_pre_enrolled is not true
              ${excludeCombinedSignups(tx, schema.signup_ready)}
            for update of u
          `;
          const proposal = current && schema.handle_changes_ready ? await readProposal(tx, userId) : null;
          if (!current || (proposal?.handle ?? current[handle]) !== expected || (!proposal && current[verified] === true)) {
            return { error: "This request changed. Review the latest handle and try again.", code: "REVIEW_STALE" };
          }
          if (approved) {
            await lockJudgeHandle(tx, provider, expected);
            if (await isVerifiedHandleTaken(tx, provider, expected.trim(), userId)) {
              return { error: `This ${label} is already verified on another account.`, code: "HANDLE_TAKEN" };
            }
          }
          if (proposal) {
            await tx`delete from public.judge_handle_change_requests where user_id = ${userId} and provider = ${provider}`;
            if (!approved) return { result: current };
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

export async function getOwnJudgeHandleChanges(c: any) {
  const { id, email } = c.get("jwtPayload") || {};
  if (!id || !email) return c.json({ error: "Unauthorized" }, 401);
  try {
    c.header("Cache-Control", "no-store");
    if (!(await readVerificationSchema(sql)).handle_changes_ready) return c.json({ result: {} });
    const rows = await sql`
      select change.provider, change.handle from public.judge_handle_change_requests change
      join users u on change.user_id = u.id where u.id = ${id} and u.email = ${email}
    `;
    return c.json({ result: Object.fromEntries(rows.map(({ provider, handle }) => [provider, handle])) });
  } catch {
    return c.json({ error: "Unable to load pending handle changes" }, 500);
  }
}
