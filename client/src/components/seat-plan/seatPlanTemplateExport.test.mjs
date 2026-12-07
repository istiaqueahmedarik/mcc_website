import assert from "node:assert/strict";
import test from "node:test";
import {
  buildPreviewFingerprint,
  buildSeatPlanTemplateRows,
  buildTemplateFilename,
  formatSeatPlanBadge,
  groupTeamAssignmentsForPreview,
  labsToSelectionKey,
  normalizeSelectedLabs,
  serializeSeatPlanTemplateCsv,
} from "./seatPlanTemplateExport.mjs";

test("normalizes lab selections and maps back to selection key", () => {
  assert.deepEqual(normalizeSelectedLabs("MMG"), ["MMG"]);
  assert.deepEqual(normalizeSelectedLabs("IC"), ["IC"]);
  assert.deepEqual(normalizeSelectedLabs("BOTH"), ["MMG", "IC"]);
  assert.deepEqual(normalizeSelectedLabs(["ic", "mmg"]), ["MMG", "IC"]);
  assert.equal(labsToSelectionKey(["MMG"]), "MMG");
  assert.equal(labsToSelectionKey(["IC"]), "IC");
  assert.equal(labsToSelectionKey(["IC", "MMG"]), "BOTH");
});

test("generates fixed-PC Individual templates for single and dual labs", () => {
  const templates = [
    { lab_code: "MMG", lab_name: "MMG Lab", fixed_pcs: [1, 2, 3] },
    { lab_code: "IC", lab_name: "IC Lab", fixed_pcs: [10, 11] },
  ];

  const dual = buildSeatPlanTemplateRows({ mode: "individual", labs: ["MMG", "IC"], templates });
  assert.deepEqual(dual.headers, ["lab", "pc_number", "mist_id"]);
  assert.deepEqual(dual.rows, [
    ["MMG", 1, ""],
    ["MMG", 2, ""],
    ["MMG", 3, ""],
    ["IC", 10, ""],
    ["IC", 11, ""],
  ]);

  const csv = serializeSeatPlanTemplateCsv({ mode: "individual", labs: ["MMG"], templates });
  assert.equal(csv, "lab,pc_number,mist_id\r\nMMG,1,\r\nMMG,2,\r\nMMG,3,\r\n");
});

test("generates fixed-PC Team templates with write and read_only role hints", () => {
  const templates = [{ lab_code: "IC", lab_name: "IC Lab", fixed_pcs: [5, 6, 7] }];
  const team = buildSeatPlanTemplateRows({ mode: "team", labs: ["IC"], templates });

  assert.deepEqual(team.headers, ["lab", "pc_number", "team_title", "access_role"]);
  assert.deepEqual(team.rows, [
    ["IC", 5, "", "write"],
    ["IC", 6, "", "read_only"],
    ["IC", 7, "", "read_only"],
  ]);
});

test("groups Team assignments into Write and Read-only seat breakdowns", () => {
  const grouped = groupTeamAssignmentsForPreview([
    { lab_code: "MMG", pc_number: 10, team_title: "MIST_Alpha", access_role: "write" },
    { lab_code: "MMG", pc_number: 11, team_title: "MIST_Alpha", access_role: "read_only" },
    { lab_code: "MMG", pc_number: 12, team_title: "MIST_Alpha", access_role: "read_only" },
    { lab_code: "IC", pc_number: 4, team_title: "MIST_Beta", access_role: "write" },
    { lab_code: "IC", pc_number: 5, team_title: "MIST_Beta", access_role: "read_only" },
  ]);

  assert.equal(grouped.length, 2);
  assert.deepEqual(grouped[0], {
    team_title: "MIST_Alpha",
    total: 3,
    write_count: 1,
    read_only_count: 2,
    write_seats: ["MMG PC-10"],
    read_only_seats: ["MMG PC-11", "MMG PC-12"],
    is_valid_triple: true,
  });
  assert.equal(grouped[1].team_title, "MIST_Beta");
  assert.equal(grouped[1].is_valid_triple, false);
});

test("formats contest card seat plan badge and detects stale preview fingerprints", () => {
  assert.equal(formatSeatPlanBadge(null), null);
  assert.equal(formatSeatPlanBadge({ has_seat_plan: false }), null);
  assert.equal(
    formatSeatPlanBadge({ has_seat_plan: true, mode: "team", labs: ["MMG", "IC"] }),
    "MMG + IC • Team",
  );
  assert.equal(
    formatSeatPlanBadge({ has_seat_plan: true, mode: "individual", labs: ["MMG"] }),
    "MMG • Individual",
  );

  const fp1 = buildPreviewFingerprint({
    mode: "individual",
    labs: ["MMG"],
    teamCollectionId: "",
    fileName: "seats.csv",
    fileSize: 120,
    fileLastModified: 1000,
  });
  const fp2 = buildPreviewFingerprint({
    mode: "team",
    labs: ["MMG"],
    teamCollectionId: "",
    fileName: "seats.csv",
    fileSize: 120,
    fileLastModified: 1000,
  });
  assert.notEqual(fp1, fp2);

  assert.equal(
    buildTemplateFilename({ contestName: "MCC TFC #4!", mode: "team", labs: ["MMG", "IC"] }),
    "mcc-tfc-4-mmg-ic-team-seat-template",
  );
});
