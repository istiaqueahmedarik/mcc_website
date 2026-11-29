import type { Context } from "hono";
import { getCookie } from "hono/cookie";
import { verify as JwtVerify } from "hono/jwt";
import sql from "../db";
import {
  buildActiveContestSummaries,
  buildLabNameMap,
  DEFAULT_LAB_NAMES,
  filterAssignmentsForLabs,
  filterTemplatesForLabs,
  isValidContestIdParam,
  normalizeMistIdKey,
  normalizeTeamTitleKey,
  normalizeVjudgeIdKey,
  resolveMySeatsForPlan,
  sanitizePublicAssignment,
  sanitizePublicSeatPlan,
  sanitizePublicTemplate,
  type ContestSeatPlanRecord,
  type LabSeatTemplate,
  type SeatAssignmentRecord,
  type SeatResolutionUser,
  type TeamMembershipRecord,
} from "../services/seatPlanTemplateService";

function extractOptionalJwt(c: Context): string | null {
  const authHeader = c.req.header("Authorization") || "";
  if (authHeader.startsWith("Bearer ")) {
    const bearer = authHeader.slice("Bearer ".length).trim();
    if (bearer) return bearer;
  }
  const cookieToken = getCookie(c, "token");
  return cookieToken && cookieToken.trim() ? cookieToken.trim() : null;
}

async function getOptionalSeatUser(c: Context): Promise<SeatResolutionUser | null> {
  const token = extractOptionalJwt(c);
  const secret = process.env.SECRET || "";
  if (!token || !secret) return null;

  try {
    const payload = await JwtVerify(token, secret, "HS256");
    const id = payload?.id;
    const email = payload?.email;
    if (!id || !email) return null;

    const rows = await sql`
      SELECT id, mist_id, vjudge_id
      FROM public.users
      WHERE id = ${String(id)} AND email = ${String(email)}
      LIMIT 1
    `;
    const user = rows[0];
    if (!user) return null;

    return {
      id: String(user.id),
      mist_id: user.mist_id ?? null,
      vjudge_id: typeof user.vjudge_id === "string" ? user.vjudge_id : null,
    };
  } catch {
    return null;
  }
}

async function fetchUserApprovedTeams(
  vjudgeKey: string,
  collectionId?: string | null,
): Promise<TeamMembershipRecord[]> {
  const rows = collectionId
    ? await sql`
        SELECT id, collection_id, team_title, member_vjudge_ids, approved
        FROM public.team_collection_teams
        WHERE approved = true
          AND collection_id = ${collectionId}
          AND EXISTS (
            SELECT 1
            FROM unnest(member_vjudge_ids) AS member_handle
            WHERE lower(btrim(member_handle)) = ${vjudgeKey}
          )
      `
    : await sql`
        SELECT id, collection_id, team_title, member_vjudge_ids, approved
        FROM public.team_collection_teams
        WHERE approved = true
          AND EXISTS (
            SELECT 1
            FROM unnest(member_vjudge_ids) AS member_handle
            WHERE lower(btrim(member_handle)) = ${vjudgeKey}
          )
      `;

  return rows.map((row: any) => ({
    id: String(row.id),
    collection_id: row.collection_id ? String(row.collection_id) : null,
    team_title: typeof row.team_title === "string" ? row.team_title : "",
    member_vjudge_ids: Array.isArray(row.member_vjudge_ids)
      ? row.member_vjudge_ids.map((m: unknown) => String(m))
      : [],
    approved: Boolean(row.approved),
  }));
}

export async function getSeatPlanTemplates(c: Context) {
  const rows = await sql`
    SELECT lab_code, lab_name, total_pcs, layout, fixed_pcs
    FROM public.lab_seat_templates
  `;

  const templates = filterTemplatesForLabs(
    rows
      .map((row: any) => sanitizePublicTemplate(row))
      .filter((tpl: LabSeatTemplate | null): tpl is LabSeatTemplate => tpl !== null),
    ["MMG", "IC"],
  );

  return c.json({ success: true, templates });
}

export async function getActiveSeatPlanSummaries(c: Context) {
  const rows = await sql`
    SELECT
      c.id AS contest_id,
      p.id AS plan_id,
      p.mode,
      p.labs,
      p.team_collection_id,
      p.updated_at
    FROM public.custom_contests c
    LEFT JOIN public.contest_seat_plans p ON p.contest_id = c.id
    WHERE c.is_active = true AND c.end_time > NOW()
    ORDER BY c.start_time ASC
  `;

  const contestIds: (string | number)[] = [];
  const plansByContestId = new Map<string, ContestSeatPlanRecord>();
  const individualPlanIds: string[] = [];
  const teamPlanIds: string[] = [];

  for (const row of rows as any[]) {
    contestIds.push(row.contest_id);
    if (row.plan_id) {
      const plan = sanitizePublicSeatPlan({
        id: row.plan_id,
        contest_id: row.contest_id,
        mode: row.mode,
        labs: row.labs,
        team_collection_id: row.team_collection_id,
        updated_at: row.updated_at,
      });
      plansByContestId.set(String(row.contest_id), plan);
      if (plan.mode === "team") {
        teamPlanIds.push(plan.id);
      } else {
        individualPlanIds.push(plan.id);
      }
    }
  }

  const user = plansByContestId.size > 0 ? await getOptionalSeatUser(c) : null;
  const assignmentsByPlanId = new Map<string, SeatAssignmentRecord[]>();
  let teams: TeamMembershipRecord[] = [];
  let labNames = { ...DEFAULT_LAB_NAMES };

  if (user && plansByContestId.size > 0) {
    const templateRows = await sql`
      SELECT lab_code, lab_name
      FROM public.lab_seat_templates
    `;
    labNames = buildLabNameMap(templateRows as any[]);

    const mistKey = normalizeMistIdKey(user.mist_id);
    if (individualPlanIds.length > 0 && mistKey) {
      const indivRows = await sql`
        SELECT seat_plan_id, lab_code, pc_number, mist_id, access_role
        FROM public.contest_seat_assignments
        WHERE seat_plan_id = ANY(${individualPlanIds}::uuid[])
          AND mist_id IS NOT NULL
          AND lower(btrim(mist_id)) = ${mistKey}
      `;
      for (const row of indivRows as any[]) {
        const planId = String(row.seat_plan_id);
        const list = assignmentsByPlanId.get(planId) || [];
        list.push(sanitizePublicAssignment(row));
        assignmentsByPlanId.set(planId, list);
      }
    }

    const vjudgeKey = normalizeVjudgeIdKey(user.vjudge_id);
    if (teamPlanIds.length > 0 && vjudgeKey) {
      teams = await fetchUserApprovedTeams(vjudgeKey);
      if (teams.length > 0) {
        const teamIds = teams.map((t) => t.id);
        const teamTitleKeys = Array.from(
          new Set(
            teams
              .map((t) => normalizeTeamTitleKey(t.team_title))
              .filter((k): k is string => k !== null),
          ),
        );

        const teamRows = await sql`
          SELECT seat_plan_id, lab_code, pc_number, team_id, team_title, access_role
          FROM public.contest_seat_assignments
          WHERE seat_plan_id = ANY(${teamPlanIds}::uuid[])
            AND (
              (team_id IS NOT NULL AND team_id::text = ANY(${teamIds}::text[]))
              OR (
                team_id IS NULL
                AND team_title IS NOT NULL
                AND lower(btrim(team_title)) = ANY(${teamTitleKeys}::text[])
              )
            )
        `;
        for (const row of teamRows as any[]) {
          const planId = String(row.seat_plan_id);
          const list = assignmentsByPlanId.get(planId) || [];
          list.push(sanitizePublicAssignment(row));
          assignmentsByPlanId.set(planId, list);
        }
      }
    }
  }

  const summaries = buildActiveContestSummaries({
    contestIds,
    plansByContestId,
    assignmentsByPlanId,
    user,
    teams,
    labNames,
  });

  return c.json({ success: true, summaries });
}

export async function getContestSeatPlan(c: Context) {
  const contestId = (c.req.param("contestId") || "").trim();
  if (!isValidContestIdParam(contestId)) {
    return c.json({ error: "Invalid contest ID" }, 400);
  }

  const planRows = await sql`
    SELECT p.id, p.contest_id, p.mode, p.labs, p.team_collection_id, p.updated_at
    FROM public.contest_seat_plans p
    JOIN public.custom_contests c ON c.id = p.contest_id
    WHERE p.contest_id = ${contestId}
    LIMIT 1
  `;

  if (planRows.length === 0) {
    return c.json({ error: "Seat plan not found" }, 404);
  }

  const seatPlan = sanitizePublicSeatPlan(planRows[0]);

  const [templateRows, assignmentRows, user] = await Promise.all([
    sql`
      SELECT lab_code, lab_name, total_pcs, layout, fixed_pcs
      FROM public.lab_seat_templates
      WHERE lab_code = ANY(${seatPlan.labs}::text[])
    `,
    sql`
      SELECT lab_code, pc_number, mist_id, team_id, team_title, access_role
      FROM public.contest_seat_assignments
      WHERE seat_plan_id = ${seatPlan.id}
        AND lab_code = ANY(${seatPlan.labs}::text[])
      ORDER BY lab_code ASC, pc_number ASC
    `,
    getOptionalSeatUser(c),
  ]);

  const templates = filterTemplatesForLabs(
    templateRows
      .map((row: any) => sanitizePublicTemplate(row))
      .filter((tpl: LabSeatTemplate | null): tpl is LabSeatTemplate => tpl !== null),
    seatPlan.labs,
  );

  const assignments = filterAssignmentsForLabs(
    (assignmentRows as any[]).map((row) => sanitizePublicAssignment(row)),
    seatPlan.labs,
  );

  const labNames = buildLabNameMap(templates);

  let teams: TeamMembershipRecord[] = [];
  if (user && seatPlan.mode === "team") {
    const vjudgeKey = normalizeVjudgeIdKey(user.vjudge_id);
    if (vjudgeKey) {
      teams = await fetchUserApprovedTeams(vjudgeKey, seatPlan.team_collection_id);
    }
  }

  const mySeats = resolveMySeatsForPlan({
    plan: seatPlan,
    assignments,
    user,
    teams,
    labNames,
  });

  return c.json({
    success: true,
    seat_plan: seatPlan,
    templates,
    assignments,
    my_seats: mySeats,
  });
}
