export type LabCode = "MMG" | "IC";
export type ContestSeatMode = "individual" | "team";
export type SeatAccessRole = "write" | "read_only";

export interface LabSeatCoordinate {
  pc_number: number;
  row: number;
  col: number;
  label: string;
}

export interface LabSeatLayout {
  rows: number;
  cols: number;
  aisle_after_cols?: number[];
  orientation?: string;
  seats: LabSeatCoordinate[];
}

export interface LabSeatTemplate {
  lab_code: LabCode;
  lab_name: string;
  total_pcs: number;
  layout: LabSeatLayout;
  fixed_pcs: number[];
}

export interface ContestSeatPlanRecord {
  id: string;
  contest_id: string | number;
  mode: ContestSeatMode;
  labs: LabCode[];
  team_collection_id: string | null;
  updated_at: string | null;
}

export interface SeatAssignmentRecord {
  seat_plan_id?: string;
  lab_code: LabCode;
  pc_number: number;
  mist_id?: string | null;
  team_id?: string | null;
  team_title?: string | null;
  access_role: SeatAccessRole;
}

export interface PublicSeatAssignment {
  lab_code: LabCode;
  pc_number: number;
  mist_id?: string;
  team_id?: string;
  team_title?: string;
  access_role: SeatAccessRole;
}

export interface ResolvedUserSeat {
  lab_code: LabCode;
  lab_name: string;
  pc_number: number;
  access_role: SeatAccessRole;
  team_title?: string;
}

export interface TeamMembershipRecord {
  id: string;
  collection_id: string | null;
  team_title: string;
  member_vjudge_ids: string[];
  approved?: boolean;
}

export interface SeatResolutionUser {
  id: string;
  mist_id: string | number | null;
  vjudge_id: string | null;
}

export interface ContestSeatPlanSummary {
  contest_id: string | number;
  has_seat_plan: boolean;
  mode: ContestSeatMode | null;
  labs: LabCode[];
  my_seats: ResolvedUserSeat[];
}

export const VALID_LAB_CODES: readonly LabCode[] = ["MMG", "IC"] as const;

export const DEFAULT_LAB_NAMES: Record<LabCode, string> = {
  MMG: "MMG Lab",
  IC: "IC Lab",
};

const LAB_SORT_ORDER: Record<LabCode, number> = {
  MMG: 0,
  IC: 1,
};

const ACCESS_ROLE_SORT_ORDER: Record<SeatAccessRole, number> = {
  write: 0,
  read_only: 1,
};

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const POSITIVE_INT_PATTERN = /^[1-9]\d{0,17}$/;

export function isLabCode(value: unknown): value is LabCode {
  return value === "MMG" || value === "IC";
}

export function normalizeLabCodes(labs: unknown): LabCode[] {
  if (!Array.isArray(labs)) return [];
  const seen = new Set<LabCode>();
  for (const item of labs) {
    if (typeof item !== "string") continue;
    const upper = item.trim().toUpperCase();
    if (isLabCode(upper)) {
      seen.add(upper);
    }
  }
  return VALID_LAB_CODES.filter((code) => seen.has(code));
}

export function normalizeAccessRole(value: unknown): SeatAccessRole {
  if (typeof value !== "string") return "write";
  const normalized = value.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (
    normalized === "read_only" ||
    normalized === "readonly" ||
    normalized === "view_only" ||
    normalized === "viewonly"
  ) {
    return "read_only";
  }
  return "write";
}

export function normalizeMistIdKey(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  const trimmed = String(value).trim();
  return trimmed.length > 0 ? trimmed.toLowerCase() : null;
}

export function normalizeVjudgeIdKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed.toLowerCase() : null;
}

export function normalizeTeamTitleKey(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim().replace(/\s+/g, " ");
  return trimmed.length > 0 ? trimmed.toLowerCase() : null;
}

export function isValidContestIdParam(raw: unknown): boolean {
  if (typeof raw !== "string") return false;
  const trimmed = raw.trim();
  return UUID_PATTERN.test(trimmed) || POSITIVE_INT_PATTERN.test(trimmed);
}

export function buildDefaultLabTemplate(labCode: LabCode): LabSeatTemplate {
  const rows = 5;
  const cols = 8;
  const totalPcs = rows * cols;
  const fixedPcs: number[] = [];
  const seats: LabSeatCoordinate[] = [];

  for (let pc = 1; pc <= totalPcs; pc += 1) {
    fixedPcs.push(pc);
    seats.push({
      pc_number: pc,
      row: Math.floor((pc - 1) / cols) + 1,
      col: ((pc - 1) % cols) + 1,
      label: `PC-${String(pc).padStart(2, "0")}`,
    });
  }

  return {
    lab_code: labCode,
    lab_name: DEFAULT_LAB_NAMES[labCode],
    total_pcs: totalPcs,
    layout: {
      rows,
      cols,
      aisle_after_cols: [4],
      orientation: "front-top",
      seats,
    },
    fixed_pcs: fixedPcs,
  };
}

export function buildDefaultLabTemplates(): LabSeatTemplate[] {
  return VALID_LAB_CODES.map((code) => buildDefaultLabTemplate(code));
}

export function buildLabNameMap(
  templates: readonly Pick<LabSeatTemplate, "lab_code" | "lab_name">[],
): Record<LabCode, string> {
  const map: Record<LabCode, string> = { ...DEFAULT_LAB_NAMES };
  for (const tpl of templates) {
    if (isLabCode(tpl.lab_code) && typeof tpl.lab_name === "string" && tpl.lab_name.trim()) {
      map[tpl.lab_code] = tpl.lab_name.trim();
    }
  }
  return map;
}

export function filterTemplatesForLabs(
  templates: readonly LabSeatTemplate[],
  configuredLabs: readonly LabCode[],
): LabSeatTemplate[] {
  const allowed = new Set(normalizeLabCodes(configuredLabs));
  return templates
    .filter((tpl) => allowed.has(tpl.lab_code))
    .sort((a, b) => LAB_SORT_ORDER[a.lab_code] - LAB_SORT_ORDER[b.lab_code]);
}

export function filterAssignmentsForLabs<T extends { lab_code: string }>(
  assignments: readonly T[],
  configuredLabs: readonly LabCode[],
): T[] {
  const allowed = new Set<string>(normalizeLabCodes(configuredLabs));
  return assignments.filter((item) => allowed.has(item.lab_code));
}

export function sanitizePublicTemplate(row: any): LabSeatTemplate | null {
  if (!row || !isLabCode(row.lab_code)) return null;
  const fixedPcs = Array.isArray(row.fixed_pcs)
    ? row.fixed_pcs
        .map((n: unknown) => Number(n))
        .filter((n: number) => Number.isInteger(n) && n > 0)
    : [];

  return {
    lab_code: row.lab_code,
    lab_name:
      typeof row.lab_name === "string" && row.lab_name.trim()
        ? row.lab_name.trim()
        : DEFAULT_LAB_NAMES[row.lab_code],
    total_pcs: Number(row.total_pcs) || fixedPcs.length,
    layout:
      row.layout && typeof row.layout === "object"
        ? row.layout
        : buildDefaultLabTemplate(row.lab_code).layout,
    fixed_pcs: fixedPcs,
  };
}

export function sanitizePublicSeatPlan(row: any): ContestSeatPlanRecord {
  const mode: ContestSeatMode = row.mode === "team" ? "team" : "individual";
  return {
    id: String(row.id),
    contest_id: row.contest_id,
    mode,
    labs: normalizeLabCodes(row.labs),
    team_collection_id: row.team_collection_id ? String(row.team_collection_id) : null,
    updated_at: row.updated_at ? new Date(row.updated_at).toISOString() : null,
  };
}

export function sanitizePublicAssignment(row: any): PublicSeatAssignment {
  const labCode: LabCode = isLabCode(row.lab_code) ? row.lab_code : "MMG";
  const result: PublicSeatAssignment = {
    lab_code: labCode,
    pc_number: Number(row.pc_number),
    access_role: normalizeAccessRole(row.access_role),
  };

  if (row.mist_id !== null && row.mist_id !== undefined && String(row.mist_id).trim() !== "") {
    result.mist_id = String(row.mist_id).trim();
  }
  if (row.team_id !== null && row.team_id !== undefined && String(row.team_id).trim() !== "") {
    result.team_id = String(row.team_id).trim();
  }
  if (row.team_title !== null && row.team_title !== undefined && String(row.team_title).trim() !== "") {
    result.team_title = String(row.team_title).trim();
  }

  return result;
}

function compareResolvedSeats(a: ResolvedUserSeat, b: ResolvedUserSeat): number {
  const roleDiff =
    ACCESS_ROLE_SORT_ORDER[a.access_role] - ACCESS_ROLE_SORT_ORDER[b.access_role];
  if (roleDiff !== 0) return roleDiff;
  const labDiff = LAB_SORT_ORDER[a.lab_code] - LAB_SORT_ORDER[b.lab_code];
  if (labDiff !== 0) return labDiff;
  return a.pc_number - b.pc_number;
}

export function resolveIndividualSeats(
  assignments: readonly SeatAssignmentRecord[],
  userMistId: string | number | null | undefined,
  labNames: Record<LabCode, string> = DEFAULT_LAB_NAMES,
): ResolvedUserSeat[] {
  const targetKey = normalizeMistIdKey(userMistId);
  if (!targetKey) return [];

  const matched: ResolvedUserSeat[] = [];
  for (const row of assignments) {
    if (!isLabCode(row.lab_code)) continue;
    const rowMistKey = normalizeMistIdKey(row.mist_id);
    if (rowMistKey && rowMistKey === targetKey) {
      matched.push({
        lab_code: row.lab_code,
        lab_name: labNames[row.lab_code] || DEFAULT_LAB_NAMES[row.lab_code],
        pc_number: Number(row.pc_number),
        access_role: normalizeAccessRole(row.access_role),
      });
    }
  }

  return matched.sort(compareResolvedSeats);
}

export function resolveTeamSeats(
  assignments: readonly SeatAssignmentRecord[],
  userVjudgeId: string | null | undefined,
  teams: readonly TeamMembershipRecord[],
  teamCollectionId: string | null | undefined,
  labNames: Record<LabCode, string> = DEFAULT_LAB_NAMES,
): ResolvedUserSeat[] {
  const vjudgeKey = normalizeVjudgeIdKey(userVjudgeId);
  if (!vjudgeKey) return [];

  const userTeams = teams.filter((team) => {
    if (team.approved === false) return false;
    if (teamCollectionId && team.collection_id !== teamCollectionId) {
      return false;
    }
    const members = Array.isArray(team.member_vjudge_ids)
      ? team.member_vjudge_ids
      : [];
    return members.some((member) => normalizeVjudgeIdKey(member) === vjudgeKey);
  });

  if (userTeams.length === 0) return [];

  const teamIds = new Set(userTeams.map((team) => String(team.id)));
  const teamTitleMap = new Map<string, string>();
  for (const team of userTeams) {
    const titleKey = normalizeTeamTitleKey(team.team_title);
    if (titleKey) {
      teamTitleMap.set(titleKey, team.team_title.trim());
    }
  }

  const matched: ResolvedUserSeat[] = [];
  for (const row of assignments) {
    if (!isLabCode(row.lab_code)) continue;
    const byTeamId = row.team_id ? teamIds.has(String(row.team_id)) : false;
    const rowTitleKey = normalizeTeamTitleKey(row.team_title);
    const byTitle = !row.team_id && rowTitleKey ? teamTitleMap.has(rowTitleKey) : false;

    if (byTeamId || byTitle) {
      const displayTitle =
        (row.team_title && row.team_title.trim()) ||
        (row.team_id
          ? userTeams.find((t) => String(t.id) === String(row.team_id))?.team_title?.trim()
          : undefined) ||
        (rowTitleKey ? teamTitleMap.get(rowTitleKey) : undefined);

      matched.push({
        lab_code: row.lab_code,
        lab_name: labNames[row.lab_code] || DEFAULT_LAB_NAMES[row.lab_code],
        pc_number: Number(row.pc_number),
        access_role: normalizeAccessRole(row.access_role),
        ...(displayTitle ? { team_title: displayTitle } : {}),
      });
    }
  }

  return matched.sort(compareResolvedSeats);
}

export function resolveMySeatsForPlan(params: {
  plan: Pick<ContestSeatPlanRecord, "mode" | "labs" | "team_collection_id">;
  assignments: readonly SeatAssignmentRecord[];
  user: SeatResolutionUser | null | undefined;
  teams?: readonly TeamMembershipRecord[];
  labNames?: Record<LabCode, string>;
}): ResolvedUserSeat[] {
  const { plan, assignments, user, teams = [], labNames = DEFAULT_LAB_NAMES } = params;
  if (!user) return [];

  const scopedAssignments = filterAssignmentsForLabs(assignments, plan.labs);
  if (plan.mode === "team") {
    return resolveTeamSeats(
      scopedAssignments,
      user.vjudge_id,
      teams,
      plan.team_collection_id,
      labNames,
    );
  }

  return resolveIndividualSeats(scopedAssignments, user.mist_id, labNames);
}

export function buildActiveContestSummaries(params: {
  contestIds: readonly (string | number)[];
  plansByContestId: ReadonlyMap<string, ContestSeatPlanRecord>;
  assignmentsByPlanId: ReadonlyMap<string, readonly SeatAssignmentRecord[]>;
  user: SeatResolutionUser | null | undefined;
  teams?: readonly TeamMembershipRecord[];
  labNames?: Record<LabCode, string>;
}): Record<string, ContestSeatPlanSummary> {
  const {
    contestIds,
    plansByContestId,
    assignmentsByPlanId,
    user,
    teams = [],
    labNames = DEFAULT_LAB_NAMES,
  } = params;

  const summaries: Record<string, ContestSeatPlanSummary> = {};

  for (const contestId of contestIds) {
    const key = String(contestId);
    const plan = plansByContestId.get(key);

    if (!plan) {
      summaries[key] = {
        contest_id: contestId,
        has_seat_plan: false,
        mode: null,
        labs: [],
        my_seats: [],
      };
      continue;
    }

    const planAssignments = assignmentsByPlanId.get(plan.id) || [];
    const mySeats = resolveMySeatsForPlan({
      plan,
      assignments: planAssignments,
      user,
      teams,
      labNames,
    });

    summaries[key] = {
      contest_id: contestId,
      has_seat_plan: true,
      mode: plan.mode,
      labs: plan.labs,
      my_seats: mySeats,
    };
  }

  return summaries;
}
