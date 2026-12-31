import type { Sql, TransactionSql } from "postgres";

export const handleFields = {
  cf: { handle: "cf_id", verified: "cf_verified", label: "Codeforces handle" },
  vjudge: { handle: "vjudge_id", verified: "vjudge_verified", label: "VJudge username" },
} as const;

export type JudgeProvider = keyof typeof handleFields;

export function normalizeJudgeHandle(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

export function judgeHandleError(provider: JudgeProvider, value: string) {
  const { label } = handleFields[provider];
  if (!value) return `${label} is required`;
  if (!/^[a-zA-Z0-9_.-]{1,64}$/.test(value) || !/[a-zA-Z0-9_]/.test(value)) {
    return `${label} must be a username with up to 64 letters, numbers, dots, underscores or hyphens`;
  }
  return null;
}

export async function isVerifiedHandleTaken(
  db: Sql | TransactionSql,
  provider: JudgeProvider,
  handle: string,
  exceptUserId: string | null = null,
) {
  const fields = handleFields[provider];
  const handleColumn = db(fields.handle);
  const verifiedColumn = db(fields.verified);
  const rows = await db`
    select 1 from users
    where ${verifiedColumn} is true
      and lower(btrim(${handleColumn})) = ${handle.toLowerCase()}
      and id is distinct from ${exceptUserId}::uuid
    limit 1
  `;
  return rows.length > 0;
}

export async function lockJudgeHandle(tx: TransactionSql, provider: JudgeProvider, handle: string) {
  const key = `mcc:judge-handle:${provider}:${handle.trim().toLowerCase()}`;
  await tx`select pg_advisory_xact_lock(hashtextextended(${key}, 0))`;
}
