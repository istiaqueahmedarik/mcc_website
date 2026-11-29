import { describe, expect, test } from "bun:test";
import { deflateRawSync } from "node:zlib";
import { Hono } from "hono";
import { sign as JwtSign } from "hono/jwt";
import {
  MAX_SEAT_PLAN_IMPORT_ROWS,
  MAX_SEAT_PLAN_UPLOAD_BYTES,
  parseAndValidateSeatPlanUpload,
  type CollectionTeamLookup,
  type ValidatedSeatAssignment,
} from "./seatPlanImportService";
import {
  buildDefaultLabTemplates,
  filterTemplatesForLabs,
  type ContestSeatPlanRecord,
} from "./seatPlanTemplateService";
import { createSeatPlanAdminRoute } from "../routes/seatPlanAdminRoute";
import type { SeatPlanAdminStore } from "../controllers/seatPlanAdminController";

/**
 * Builds a minimal, spec-compliant binary .xlsx (ZIP + OOXML) buffer for tests.
 */
function buildSyntheticXlsx(rows: (string | number)[][]): Uint8Array {
  const sharedStrings: string[] = [];
  const sharedIndex = new Map<string, number>();

  const internString = (text: string): number => {
    const existing = sharedIndex.get(text);
    if (existing !== undefined) return existing;
    const idx = sharedStrings.length;
    sharedStrings.push(text);
    sharedIndex.set(text, idx);
    return idx;
  };

  const escapeXml = (s: string) =>
    s
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&apos;");

  const colLetter = (idx: number) => String.fromCharCode(65 + idx);

  const rowXml = rows
    .map((cells, rIdx) => {
      const rNum = rIdx + 1;
      const cellXml = cells
        .map((val, cIdx) => {
          const ref = `${colLetter(cIdx)}${rNum}`;
          if (typeof val === "number") {
            return `<c r="${ref}"><v>${val}</v></c>`;
          }
          const sIdx = internString(String(val));
          return `<c r="${ref}" t="s"><v>${sIdx}</v></c>`;
        })
        .join("");
      return `<row r="${rNum}">${cellXml}</row>`;
    })
    .join("");

  const sheetXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">` +
    `<sheetData>${rowXml}</sheetData>` +
    `</worksheet>`;

  const sharedStringsXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="${sharedStrings.length}" uniqueCount="${sharedStrings.length}">` +
    sharedStrings.map((s) => `<si><t>${escapeXml(s)}</t></si>`).join("") +
    `</sst>`;

  const workbookXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">` +
    `<sheets><sheet name="SeatPlan" sheetId="1" r:id="rId1"/></sheets>` +
    `</workbook>`;

  const relsXml =
    `<?xml version="1.0" encoding="UTF-8"?>` +
    `<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">` +
    `<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>` +
    `</Relationships>`;

  const zipFiles: Array<{ name: string; content: Uint8Array }> = [
    { name: "xl/workbook.xml", content: new TextEncoder().encode(workbookXml) },
    { name: "xl/_rels/workbook.xml.rels", content: new TextEncoder().encode(relsXml) },
    { name: "xl/sharedStrings.xml", content: new TextEncoder().encode(sharedStringsXml) },
    { name: "xl/worksheets/sheet1.xml", content: new TextEncoder().encode(sheetXml) },
  ];

  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of zipFiles) {
    const nameBytes = new TextEncoder().encode(file.name);
    const compressed = deflateRawSync(file.content);

    const lh = new Uint8Array(30 + nameBytes.length);
    const lhv = new DataView(lh.buffer);
    lhv.setUint32(0, 0x04034b50, true);
    lhv.setUint16(4, 20, true);
    lhv.setUint16(8, 8, true); // deflate
    lhv.setUint32(18, compressed.byteLength, true);
    lhv.setUint32(22, file.content.byteLength, true);
    lhv.setUint16(26, nameBytes.length, true);
    lh.set(nameBytes, 30);

    localParts.push(lh, compressed);

    const cd = new Uint8Array(46 + nameBytes.length);
    const cdv = new DataView(cd.buffer);
    cdv.setUint32(0, 0x02014b50, true);
    cdv.setUint16(4, 20, true);
    cdv.setUint16(6, 20, true);
    cdv.setUint16(10, 8, true); // deflate
    cdv.setUint32(20, compressed.byteLength, true);
    cdv.setUint32(24, file.content.byteLength, true);
    cdv.setUint16(28, nameBytes.length, true);
    cdv.setUint32(42, offset, true);
    cd.set(nameBytes, 46);

    centralParts.push(cd);
    offset += lh.byteLength + compressed.byteLength;
  }

  const centralSize = centralParts.reduce((acc, p) => acc + p.byteLength, 0);
  const eocd = new Uint8Array(22);
  const eocdv = new DataView(eocd.buffer);
  eocdv.setUint32(0, 0x06054b50, true);
  eocdv.setUint16(8, zipFiles.length, true);
  eocdv.setUint16(10, zipFiles.length, true);
  eocdv.setUint32(12, centralSize, true);
  eocdv.setUint32(16, offset, true);

  const totalLen = offset + centralSize + eocd.byteLength;
  const out = new Uint8Array(totalLen);
  let pos = 0;
  for (const part of [...localParts, ...centralParts, eocd]) {
    out.set(part, pos);
    pos += part.byteLength;
  }
  return out;
}

const ALL_TEMPLATES = buildDefaultLabTemplates();
const COLLECTION_TEAMS: CollectionTeamLookup[] = [
  { id: "team-alpha-uuid", team_title: "MIST_Alpha" },
  { id: "team-beta-uuid", team_title: "MIST_Beta" },
];

describe("seatPlanImportService — CSV & XLSX parsing and validation", () => {
  test("parses and validates single-lab individual CSV with omitted lab column", () => {
    const csv = "PC_Number,MIST_ID\n1,202314001\n2,202314002\n";
    const result = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(csv),
      filename: "mmg-individual.csv",
      mode: "individual",
      labs: ["MMG"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["MMG"]),
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.summary).toEqual({
      total_pcs: 2,
      by_lab: { MMG: 2 },
      write_count: 2,
      read_only_count: 0,
      teams_count: 0,
    });
    expect(result.assignments).toEqual([
      { lab_code: "MMG", pc_number: 1, mist_id: "202314001", team_id: null, team_title: null, access_role: "write" },
      { lab_code: "MMG", pc_number: 2, mist_id: "202314002", team_id: null, team_title: null, access_role: "write" },
    ]);
  });

  test("parses and validates dual-lab individual .xlsx workbook", () => {
    const xlsxBytes = buildSyntheticXlsx([
      ["lab", "pc_number", "mist_id"],
      ["MMG", 1, "202314001"],
      ["IC", 5, "202314002"],
    ]);

    const result = parseAndValidateSeatPlanUpload({
      bytes: xlsxBytes,
      filename: "dual-lab.xlsx",
      mode: "individual",
      labs: ["MMG", "IC"],
      templates: ALL_TEMPLATES,
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.summary).toEqual({
      total_pcs: 2,
      by_lab: { MMG: 1, IC: 1 },
      write_count: 2,
      read_only_count: 0,
      teams_count: 0,
    });
  });

  test("validates 3-PC team CSV with view_only/readonly aliases and linked collection", () => {
    const csv = [
      "lab,pc_number,team_title,access_role",
      "MMG,10,MIST_Alpha,write",
      "MMG,11,mist_alpha,view_only",
      "MMG,12,MIST_Alpha,readonly",
    ].join("\n");

    const result = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(csv),
      filename: "team-seats.csv",
      mode: "team",
      labs: ["MMG", "IC"],
      templates: ALL_TEMPLATES,
      collectionTeams: COLLECTION_TEAMS,
    });

    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
    expect(result.summary).toEqual({
      total_pcs: 3,
      by_lab: { MMG: 3, IC: 0 },
      write_count: 1,
      read_only_count: 2,
      teams_count: 1,
    });
    expect(result.assignments.every((a) => a.team_id === "team-alpha-uuid")).toBe(true);
    expect(result.assignments.map((a) => a.access_role)).toEqual([
      "write",
      "read_only",
      "read_only",
    ]);
  });

  test("rejects unknown fixed PC number, duplicate PC, and duplicate mist_id", () => {
    const unknownPcCsv = "lab,pc_number,mist_id\nMMG,999,202314001\n";
    const r1 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(unknownPcCsv),
      filename: "bad-pc.csv",
      mode: "individual",
      labs: ["MMG"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["MMG"]),
    });
    expect(r1.valid).toBe(false);
    expect(r1.errors[0].column).toBe("pc_number");
    expect(r1.errors[0].message.toLowerCase()).toContain("unknown fixed pc");

    const dupPcCsv = "lab,pc_number,mist_id\nIC,4,202314001\nIC,4,202314002\n";
    const r2 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(dupPcCsv),
      filename: "dup-pc.csv",
      mode: "individual",
      labs: ["IC"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["IC"]),
    });
    expect(r2.valid).toBe(false);
    expect(r2.errors[0].message.toLowerCase()).toContain("duplicate pc");

    const dupMistCsv = "lab,pc_number,mist_id\nMMG,1,202314001\nMMG,2,202314001\n";
    const r3 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(dupMistCsv),
      filename: "dup-mist.csv",
      mode: "individual",
      labs: ["MMG"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["MMG"]),
    });
    expect(r3.valid).toBe(false);
    expect(r3.errors[0].column).toBe("mist_id");
    expect(r3.errors[0].message.toLowerCase()).toContain("duplicate mist_id");
  });

  test("rejects team with 2 PCs, team with 2 write PCs, and unknown team in collection", () => {
    const twoPcCsv = "lab,pc_number,team_title,access_role\nIC,1,MIST_Alpha,write\nIC,2,MIST_Alpha,read_only\n";
    const r1 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(twoPcCsv),
      filename: "two-pcs.csv",
      mode: "team",
      labs: ["IC"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["IC"]),
      collectionTeams: COLLECTION_TEAMS,
    });
    expect(r1.valid).toBe(false);
    expect(r1.errors.some((e) => e.message.includes("3 PCs (1 write, 2 read_only)"))).toBe(true);

    const twoWriteCsv = [
      "lab,pc_number,team_title,access_role",
      "IC,1,MIST_Alpha,write",
      "IC,2,MIST_Alpha,write",
      "IC,3,MIST_Alpha,read_only",
    ].join("\n");
    const r2 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(twoWriteCsv),
      filename: "two-writes.csv",
      mode: "team",
      labs: ["IC"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["IC"]),
      collectionTeams: COLLECTION_TEAMS,
    });
    expect(r2.valid).toBe(false);
    expect(r2.errors.some((e) => e.message.includes("exactly 1 write PC"))).toBe(true);

    const unknownTeamCsv = [
      "lab,pc_number,team_title,access_role",
      "IC,1,Ghost_Team,write",
      "IC,2,Ghost_Team,read_only",
      "IC,3,Ghost_Team,read_only",
    ].join("\n");
    const r3 = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(unknownTeamCsv),
      filename: "unknown-team.csv",
      mode: "team",
      labs: ["IC"],
      templates: filterTemplatesForLabs(ALL_TEMPLATES, ["IC"]),
      collectionTeams: COLLECTION_TEAMS,
    });
    expect(r3.valid).toBe(false);
    expect(r3.errors.some((e) => e.message.toLowerCase().includes("unknown team"))).toBe(true);
  });

  test("enforces size bounds, row limits, dual-lab requirement, and rejects malformed .xlsx", () => {
    const oversized = new Uint8Array(MAX_SEAT_PLAN_UPLOAD_BYTES + 16);
    const rSize = parseAndValidateSeatPlanUpload({
      bytes: oversized,
      filename: "huge.csv",
      mode: "individual",
      labs: ["MMG"],
      templates: ALL_TEMPLATES,
    });
    expect(rSize.valid).toBe(false);
    expect(rSize.errors[0].message.toLowerCase()).toContain("maximum allowed size");

    const tooManyRows = [
      "pc_number,mist_id",
      ...Array.from({ length: MAX_SEAT_PLAN_IMPORT_ROWS + 1 }, (_, i) => `${(i % 40) + 1},202314${String(i).padStart(3, "0")}`),
    ].join("\n");
    const rRows = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(tooManyRows),
      filename: "many.csv",
      mode: "individual",
      labs: ["MMG"],
      templates: ALL_TEMPLATES,
    });
    expect(rRows.valid).toBe(false);
    expect(rRows.errors[0].message).toContain(`${MAX_SEAT_PLAN_IMPORT_ROWS}`);

    const malformedXlsx = new TextEncoder().encode("not-a-valid-zip-workbook");
    const rBadXlsx = parseAndValidateSeatPlanUpload({
      bytes: malformedXlsx,
      filename: "broken.xlsx",
      mode: "individual",
      labs: ["MMG"],
      templates: ALL_TEMPLATES,
    });
    expect(rBadXlsx.valid).toBe(false);
    expect(rBadXlsx.errors[0].message.toLowerCase()).toContain("malformed .xlsx");

    const missingLabDual = "pc_number,mist_id\n1,202314001\n";
    const rMissingLab = parseAndValidateSeatPlanUpload({
      bytes: new TextEncoder().encode(missingLabDual),
      filename: "missing-lab.csv",
      mode: "individual",
      labs: ["MMG", "IC"],
      templates: ALL_TEMPLATES,
    });
    expect(rMissingLab.valid).toBe(false);
    expect(rMissingLab.errors[0].column).toBe("lab");
  });
});

describe("seatPlanAdminRoute — loopback API verification", () => {
  const TEST_SECRET = "track2-loopback-test-secret";

  function createLoopbackApp() {
    process.env.SECRET = TEST_SECRET;
    const savedPlans = new Map<
      string,
      { plan: ContestSeatPlanRecord; assignments: ValidatedSeatAssignment[] }
    >();

    const store: SeatPlanAdminStore = {
      async isAdmin(id, email) {
        return id === "admin-1" && email === "admin@mist.ac.bd";
      },
      async contestExists(contestId) {
        return contestId === "42" || contestId === "43" || contestId === "55";
      },
      async getTemplatesForLabs(labs) {
        return filterTemplatesForLabs(ALL_TEMPLATES, labs);
      },
      async getCollectionTeams(collectionId) {
        return collectionId === "11111111-1111-4111-8111-111111111111"
          ? COLLECTION_TEAMS
          : null;
      },
      async saveSeatPlanTransaction(params) {
        const plan: ContestSeatPlanRecord = {
          id: `plan-${params.contestId}`,
          contest_id: params.contestId,
          mode: params.mode,
          labs: params.labs,
          team_collection_id: params.teamCollectionId,
          updated_at: "2026-11-30T00:00:00.000Z",
        };
        savedPlans.set(params.contestId, { plan, assignments: params.assignments });
        return plan;
      },
      async deleteSeatPlan(contestId) {
        return savedPlans.delete(contestId);
      },
    };

    const app = new Hono();
    app.route("/seat-plans/admin", createSeatPlanAdminRoute(store));
    return { app, savedPlans };
  }

  test("rejects unauthenticated and non-admin callers with 401 on all admin routes", async () => {
    const { app } = createLoopbackApp();
    const studentToken = await JwtSign(
      { id: "student-1", email: "student@mist.ac.bd" },
      TEST_SECRET,
      "HS256",
    );

    const unauthSave = await app.request("/seat-plans/admin/save", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ contest_id: "42", mode: "individual", labs: ["MMG"], csv: "pc_number,mist_id\n1,202314001" }),
    });
    expect(unauthSave.status).toBe(401);

    const studentSave = await app.request("/seat-plans/admin/save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${studentToken}`,
      },
      body: JSON.stringify({ contest_id: "42", mode: "individual", labs: ["MMG"], csv: "pc_number,mist_id\n1,202314001" }),
    });
    expect(studentSave.status).toBe(401);

    const studentDelete = await app.request("/seat-plans/admin/42", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${studentToken}` },
    });
    expect(studentDelete.status).toBe(401);
  });

  test("supports admin CSV preview, .xlsx save, 400 rejection without mutation, and delete", async () => {
    const { app, savedPlans } = createLoopbackApp();
    const adminToken = await JwtSign(
      { id: "admin-1", email: "admin@mist.ac.bd" },
      TEST_SECRET,
      "HS256",
    );

    // 1. Preview CSV via JSON (no DB write)
    const previewRes = await app.request("/seat-plans/admin/preview", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        contest_id: "42",
        mode: "individual",
        labs: ["MMG"],
        csv: "pc_number,mist_id\n1,202314001\n2,202314002\n",
      }),
    });
    expect(previewRes.status).toBe(200);
    const previewJson: any = await previewRes.json();
    expect(previewJson.success).toBe(true);
    expect(previewJson.valid).toBe(true);
    expect(previewJson.assignments.length).toBe(2);
    expect(savedPlans.size).toBe(0);

    // 2. Save dual-lab .xlsx via multipart/form-data
    const xlsxBytes = buildSyntheticXlsx([
      ["lab", "pc_number", "mist_id"],
      ["MMG", 1, "202314001"],
      ["IC", 4, "202314002"],
    ]);
    const form = new FormData();
    form.append("contest_id", "43");
    form.append("mode", "individual");
    form.append("labs", JSON.stringify(["MMG", "IC"]));
    form.append(
      "file",
      new File([xlsxBytes], "seats.xlsx", {
        type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      }),
    );

    const saveRes = await app.request("/seat-plans/admin/save", {
      method: "POST",
      headers: { Authorization: `Bearer ${adminToken}` },
      body: form,
    });
    expect(saveRes.status).toBe(200);
    const saveJson: any = await saveRes.json();
    expect(saveJson.success).toBe(true);
    expect(saveJson.assignments.length).toBe(2);
    expect(savedPlans.get("43")?.assignments.length).toBe(2);

    // 3. Invalid save returns 400 and preserves existing seat plan untouched
    const badSaveRes = await app.request("/seat-plans/admin/save", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        contest_id: "43",
        mode: "individual",
        labs: ["MMG"],
        csv: "pc_number,mist_id\n999,202314001\n",
      }),
    });
    expect(badSaveRes.status).toBe(400);
    const badSaveJson: any = await badSaveRes.json();
    expect(badSaveJson.valid).toBe(false);
    expect(badSaveJson.errors.length).toBeGreaterThan(0);
    expect(savedPlans.get("43")?.assignments.length).toBe(2);

    // 4. Delete returns 200 then 404
    const delRes = await app.request("/seat-plans/admin/43", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delRes.status).toBe(200);
    expect(savedPlans.has("43")).toBe(false);

    const delAgainRes = await app.request("/seat-plans/admin/43", {
      method: "DELETE",
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    expect(delAgainRes.status).toBe(404);
  });
});
