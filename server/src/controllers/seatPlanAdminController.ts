import type { Context } from "hono";
import {
  buildDefaultLabTemplates,
  filterTemplatesForLabs,
  isValidContestIdParam,
  normalizeLabCodes,
  sanitizePublicSeatPlan,
  sanitizePublicTemplate,
  type ContestSeatMode,
  type ContestSeatPlanRecord,
  type LabCode,
  type LabSeatTemplate,
} from "../services/seatPlanTemplateService";
import {
  MAX_SEAT_PLAN_UPLOAD_BYTES,
  parseAndValidateSeatPlanUpload,
  type CollectionTeamLookup,
  type ValidatedSeatAssignment,
} from "../services/seatPlanImportService";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface SeatPlanAdminStore {
  isAdmin(id: string, email: string): Promise<boolean>;
  contestExists(contestId: string): Promise<boolean>;
  getTemplatesForLabs(labs: readonly LabCode[]): Promise<LabSeatTemplate[]>;
  getCollectionTeams(collectionId: string): Promise<CollectionTeamLookup[] | null>;
  saveSeatPlanTransaction(params: {
    contestId: string;
    mode: ContestSeatMode;
    labs: LabCode[];
    teamCollectionId: string | null;
    adminUserId: string;
    assignments: ValidatedSeatAssignment[];
  }): Promise<ContestSeatPlanRecord>;
  deleteSeatPlan(contestId: string): Promise<boolean>;
}

async function getSql() {
  const mod = await import("../db");
  return mod.default;
}

const defaultAdminStore: SeatPlanAdminStore = {
  async isAdmin(id: string, email: string) {
    if (!id || !email) return false;
    const sql = await getSql();
    const rows = await sql`
      SELECT id
      FROM public.users
      WHERE id = ${id} AND email = ${email} AND admin = true
      LIMIT 1
    `;
    return rows.length > 0;
  },

  async contestExists(contestId: string) {
    const sql = await getSql();
    const rows = await sql`
      SELECT id
      FROM public.custom_contests
      WHERE id = ${contestId}
      LIMIT 1
    `;
    return rows.length > 0;
  },

  async getTemplatesForLabs(labs: readonly LabCode[]) {
    const sql = await getSql();
    const rows = await sql`
      SELECT lab_code, lab_name, total_pcs, layout, fixed_pcs
      FROM public.lab_seat_templates
      WHERE lab_code = ANY(${labs as string[]}::text[])
    `;
    const templates = rows
      .map((row: any) => sanitizePublicTemplate(row))
      .filter((tpl: LabSeatTemplate | null): tpl is LabSeatTemplate => tpl !== null);

    if (templates.length === 0) {
      return filterTemplatesForLabs(buildDefaultLabTemplates(), labs);
    }
    return filterTemplatesForLabs(templates, labs);
  },

  async getCollectionTeams(collectionId: string) {
    const sql = await getSql();
    const colRows = await sql`
      SELECT id
      FROM public.team_collections
      WHERE id = ${collectionId}
      LIMIT 1
    `;
    if (colRows.length === 0) return null;

    const teamRows = await sql`
      SELECT id, team_title
      FROM public.team_collection_teams
      WHERE collection_id = ${collectionId}
        AND approved = true
    `;
    return teamRows.map((row: any) => ({
      id: String(row.id),
      team_title: typeof row.team_title === "string" ? row.team_title : "",
    }));
  },

  async saveSeatPlanTransaction(params) {
    const { contestId, mode, labs, teamCollectionId, adminUserId, assignments } = params;
    const sql = await getSql();

    return sql.begin(async (tx: any) => {
      const planRows = await tx`
        INSERT INTO public.contest_seat_plans (
          contest_id,
          mode,
          labs,
          team_collection_id,
          created_by,
          updated_at
        )
        VALUES (
          ${contestId},
          ${mode},
          ${labs},
          ${teamCollectionId},
          ${adminUserId},
          NOW()
        )
        ON CONFLICT (contest_id)
        DO UPDATE SET
          mode = EXCLUDED.mode,
          labs = EXCLUDED.labs,
          team_collection_id = EXCLUDED.team_collection_id,
          created_by = EXCLUDED.created_by,
          updated_at = NOW()
        RETURNING id, contest_id, mode, labs, team_collection_id, updated_at
      `;

      const plan = sanitizePublicSeatPlan(planRows[0]);

      await tx`
        DELETE FROM public.contest_seat_assignments
        WHERE seat_plan_id = ${plan.id}
      `;

      if (assignments.length > 0) {
        const rowsToInsert = assignments.map((item) => ({
          seat_plan_id: plan.id,
          lab_code: item.lab_code,
          pc_number: item.pc_number,
          mist_id: item.mist_id,
          team_id: item.team_id,
          team_title: item.team_title,
          access_role: item.access_role,
        }));

        await tx`
          INSERT INTO public.contest_seat_assignments ${tx(
            rowsToInsert,
            "seat_plan_id",
            "lab_code",
            "pc_number",
            "mist_id",
            "team_id",
            "team_title",
            "access_role",
          )}
        `;
      }

      return plan;
    });
  },

  async deleteSeatPlan(contestId: string) {
    const sql = await getSql();
    const rows = await sql`
      DELETE FROM public.contest_seat_plans
      WHERE contest_id = ${contestId}
      RETURNING id
    `;
    return rows.length > 0;
  },
};

interface ExtractedImportRequest {
  contestId: string;
  mode: ContestSeatMode;
  labs: LabCode[];
  teamCollectionId: string | null;
  bytes: Uint8Array;
  filename: string;
  mimeType: string;
}

function parseLabsField(raw: unknown): LabCode[] {
  if (Array.isArray(raw)) return normalizeLabCodes(raw);
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed) return [];
    if (trimmed.startsWith("[")) {
      try {
        const parsed = JSON.parse(trimmed);
        return normalizeLabCodes(parsed);
      } catch {
        return [];
      }
    }
    return normalizeLabCodes(trimmed.split(","));
  }
  return [];
}

async function extractImportRequest(
  c: Context,
): Promise<{ ok: true; data: ExtractedImportRequest } | { ok: false; error: string }> {
  const contentType = (c.req.header("Content-Type") || "").toLowerCase();

  let rawContestId: unknown;
  let rawMode: unknown;
  let rawLabs: unknown;
  let rawTeamCollectionId: unknown;
  let bytes: Uint8Array | null = null;
  let filename = "";
  let mimeType = "";

  if (contentType.includes("multipart/form-data")) {
    const formData = await c.req.formData();
    rawContestId = formData.get("contest_id");
    rawMode = formData.get("mode");
    const labEntries = formData.getAll("labs");
    rawLabs = labEntries.length > 1 ? labEntries : formData.get("labs");
    rawTeamCollectionId = formData.get("team_collection_id");

    const fileEntry = formData.get("file");
    const csvEntry = formData.get("csv");

    if (fileEntry && typeof fileEntry === "object" && "arrayBuffer" in fileEntry) {
      const file = fileEntry as File;
      if (file.size > MAX_SEAT_PLAN_UPLOAD_BYTES) {
        return {
          ok: false,
          error: `Uploaded file exceeds the maximum allowed size of ${MAX_SEAT_PLAN_UPLOAD_BYTES / (1024 * 1024)} MB`,
        };
      }
      bytes = new Uint8Array(await file.arrayBuffer());
      filename = file.name || "";
      mimeType = file.type || "";
    } else if (typeof csvEntry === "string" && csvEntry.trim()) {
      bytes = new TextEncoder().encode(csvEntry);
      filename = "upload.csv";
      mimeType = "text/csv";
    }
  } else {
    let body: any;
    try {
      body = await c.req.json();
    } catch {
      return { ok: false, error: "Invalid JSON request body" };
    }

    rawContestId = body?.contest_id;
    rawMode = body?.mode;
    rawLabs = body?.labs;
    rawTeamCollectionId = body?.team_collection_id;
    filename = typeof body?.filename === "string" ? body.filename : "";
    mimeType = typeof body?.mime_type === "string" ? body.mime_type : "";

    if (typeof body?.file_base64 === "string" && body.file_base64.trim()) {
      try {
        const cleaned = body.file_base64.replace(/^data:[^;]+;base64,/i, "").trim();
        bytes = new Uint8Array(Buffer.from(cleaned, "base64"));
      } catch {
        return { ok: false, error: "Invalid base64 file payload" };
      }
    } else if (typeof body?.csv === "string" && body.csv.trim()) {
      bytes = new TextEncoder().encode(body.csv);
      if (!filename) filename = "upload.csv";
      if (!mimeType) mimeType = "text/csv";
    }
  }

  const contestId =
    rawContestId !== null && rawContestId !== undefined ? String(rawContestId).trim() : "";
  if (!isValidContestIdParam(contestId)) {
    return { ok: false, error: "Valid contest_id is required" };
  }

  const modeStr = typeof rawMode === "string" ? rawMode.trim().toLowerCase() : "";
  if (modeStr !== "individual" && modeStr !== "team") {
    return { ok: false, error: 'mode must be "individual" or "team"' };
  }

  const labs = parseLabsField(rawLabs);
  if (labs.length === 0) {
    return { ok: false, error: 'labs must be a non-empty subset of ["MMG", "IC"]' };
  }

  const rawColStr =
    rawTeamCollectionId !== null && rawTeamCollectionId !== undefined
      ? String(rawTeamCollectionId).trim()
      : "";
  let teamCollectionId: string | null = null;
  if (rawColStr) {
    if (!UUID_PATTERN.test(rawColStr)) {
      return { ok: false, error: "team_collection_id must be a valid UUID" };
    }
    teamCollectionId = rawColStr;
  }

  if (!bytes || bytes.byteLength === 0) {
    return { ok: false, error: "A .csv or .xlsx file is required" };
  }

  return {
    ok: true,
    data: {
      contestId,
      mode: modeStr,
      labs,
      teamCollectionId: modeStr === "team" ? teamCollectionId : null,
      bytes,
      filename,
      mimeType,
    },
  };
}

export function createSeatPlanAdminHandlers(store: SeatPlanAdminStore = defaultAdminStore) {
  async function requireAdminPayload(c: Context): Promise<{ id: string; email: string } | null> {
    const payload = (c.get("jwtPayload") || {}) as { id?: unknown; email?: unknown };
    const id = payload?.id ? String(payload.id) : "";
    const email = payload?.email ? String(payload.email) : "";
    if (!id || !email) return null;
    const allowed = await store.isAdmin(id, email);
    return allowed ? { id, email } : null;
  }

  async function runValidationPipeline(c: Context) {
    const extracted = await extractImportRequest(c);
    if (!extracted.ok) {
      return { errorResponse: c.json({ success: false, error: extracted.error }, 400) };
    }

    const { data } = extracted;
    const exists = await store.contestExists(data.contestId);
    if (!exists) {
      return { errorResponse: c.json({ success: false, error: "Contest not found" }, 404) };
    }

    const templates = await store.getTemplatesForLabs(data.labs);

    let collectionTeams: CollectionTeamLookup[] | null = null;
    if (data.mode === "team" && data.teamCollectionId) {
      collectionTeams = await store.getCollectionTeams(data.teamCollectionId);
      if (collectionTeams === null) {
        return {
          errorResponse: c.json({ success: false, error: "Linked team collection not found" }, 404),
        };
      }
    }

    const result = parseAndValidateSeatPlanUpload({
      bytes: data.bytes,
      filename: data.filename,
      mimeType: data.mimeType,
      mode: data.mode,
      labs: data.labs,
      templates,
      collectionTeams,
    });

    return { data, result };
  }

  async function previewSeatPlanImport(c: Context) {
    const admin = await requireAdminPayload(c);
    if (!admin) return c.json({ error: "Unauthorized" }, 401);

    const outcome = await runValidationPipeline(c);
    if ("errorResponse" in outcome) return outcome.errorResponse;

    const { result } = outcome;
    return c.json({
      success: true,
      valid: result.valid,
      summary: result.summary,
      assignments: result.assignments,
      errors: result.errors,
    });
  }

  async function saveSeatPlanImport(c: Context) {
    const admin = await requireAdminPayload(c);
    if (!admin) return c.json({ error: "Unauthorized" }, 401);

    const outcome = await runValidationPipeline(c);
    if ("errorResponse" in outcome) return outcome.errorResponse;

    const { data, result } = outcome;
    if (!result.valid) {
      return c.json(
        {
          success: false,
          valid: false,
          summary: result.summary,
          assignments: [],
          errors: result.errors,
        },
        400,
      );
    }

    const seatPlan = await store.saveSeatPlanTransaction({
      contestId: data.contestId,
      mode: data.mode,
      labs: data.labs,
      teamCollectionId: data.teamCollectionId,
      adminUserId: admin.id,
      assignments: result.assignments,
    });

    return c.json({
      success: true,
      seat_plan: seatPlan,
      summary: result.summary,
      assignments: result.assignments,
    });
  }

  async function deleteContestSeatPlan(c: Context) {
    const admin = await requireAdminPayload(c);
    if (!admin) return c.json({ error: "Unauthorized" }, 401);

    const contestId = (c.req.param("contestId") || "").trim();
    if (!isValidContestIdParam(contestId)) {
      return c.json({ error: "Invalid contest ID" }, 400);
    }

    const deleted = await store.deleteSeatPlan(contestId);
    if (!deleted) {
      return c.json({ error: "Seat plan not found" }, 404);
    }

    return c.json({
      success: true,
      deleted: true,
      contest_id: contestId,
    });
  }

  return {
    previewSeatPlanImport,
    saveSeatPlanImport,
    deleteContestSeatPlan,
  };
}

const defaultHandlers = createSeatPlanAdminHandlers();

export const previewSeatPlanImport = defaultHandlers.previewSeatPlanImport;
export const saveSeatPlanImport = defaultHandlers.saveSeatPlanImport;
export const deleteContestSeatPlan = defaultHandlers.deleteContestSeatPlan;
