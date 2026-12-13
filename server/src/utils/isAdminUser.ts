import sql from "../db";

export async function isAdminUser(c: { get(key: "jwtPayload"): { id?: string; email?: string } | undefined }) {
  const { id, email } = c.get("jwtPayload") || {};
  if (!id || !email) return false;
  const rows = await sql`
    select id from users where id = ${id} and email = ${email} and admin is true
  `;
  return rows.length > 0;
}
