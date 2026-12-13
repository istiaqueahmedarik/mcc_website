import assert from "node:assert/strict";
import test from "node:test";
import {
  buildLabSeatCells,
  formatInlineSeatSummary,
  getConfiguredLabTemplates,
  matchesSeatSearch,
  pickInitialLabTab,
} from "./seatPlanViewerUtils.mjs";

const SAMPLE_TEMPLATES = [
  {
    lab_code: "MMG",
    lab_name: "MMG Lab",
    total_pcs: 4,
    fixed_pcs: [1, 2, 12, 13],
    layout: {
      rows: 2,
      cols: 2,
      seats: [
        { pc_number: 1, row: 1, col: 1, label: "PC-01" },
        { pc_number: 2, row: 1, col: 2, label: "PC-02" },
        { pc_number: 12, row: 2, col: 1, label: "PC-12" },
        { pc_number: 13, row: 2, col: 2, label: "PC-13" },
      ],
    },
  },
  {
    lab_code: "IC",
    lab_name: "IC Lab",
    total_pcs: 4,
    fixed_pcs: [5, 6, 7, 8],
    layout: {
      rows: 2,
      cols: 2,
      seats: [
        { pc_number: 5, row: 1, col: 1, label: "PC-05" },
        { pc_number: 6, row: 1, col: 2, label: "PC-06" },
        { pc_number: 7, row: 2, col: 1, label: "PC-07" },
        { pc_number: 8, row: 2, col: 2, label: "PC-08" },
      ],
    },
  },
];

test("renders strictly the lab templates configured on the contest", () => {
  const mmgOnly = getConfiguredLabTemplates({ labs: ["MMG"] }, SAMPLE_TEMPLATES);
  assert.deepEqual(mmgOnly.map((t) => t.lab_code), ["MMG"]);

  const icOnly = getConfiguredLabTemplates({ labs: ["IC"] }, SAMPLE_TEMPLATES);
  assert.deepEqual(icOnly.map((t) => t.lab_code), ["IC"]);

  const dual = getConfiguredLabTemplates({ labs: ["IC", "MMG"] }, SAMPLE_TEMPLATES);
  assert.deepEqual(dual.map((t) => t.lab_code), ["MMG", "IC"]);
});

test("formats logged-in inline summary for Individual and 3-PC Team contests", () => {
  assert.equal(formatInlineSeatSummary({ has_seat_plan: true, mode: "individual", my_seats: [] }), null);

  const indiv = formatInlineSeatSummary({
    has_seat_plan: true,
    mode: "individual",
    my_seats: [{ lab_code: "MMG", lab_name: "MMG Lab", pc_number: 12, access_role: "write" }],
  });
  assert.equal(indiv.mode, "individual");
  assert.equal(indiv.primaryText, "MMG Lab • PC 12");

  const team = formatInlineSeatSummary({
    has_seat_plan: true,
    mode: "team",
    my_seats: [
      { lab_code: "IC", lab_name: "IC Lab", pc_number: 7, access_role: "read_only", team_title: "MIST_Alpha" },
      { lab_code: "IC", lab_name: "IC Lab", pc_number: 5, access_role: "write", team_title: "MIST_Alpha" },
      { lab_code: "IC", lab_name: "IC Lab", pc_number: 6, access_role: "read_only", team_title: "MIST_Alpha" },
    ],
  });
  assert.equal(team.mode, "team");
  assert.equal(team.teamTitle, "MIST_Alpha");
  assert.equal(team.labGroups.length, 1);
  assert.deepEqual(
    team.labGroups[0].seats.map((s) => `${s.pc_number}:${s.roleLabel}`),
    ["5:Write", "6:Read-only", "7:Read-only"],
  );
});

test("highlights Individual seat, Team 3-PC seats (1 Write + 2 Read-only), and logged-out search", () => {
  // Individual highlight
  const indivGrid = buildLabSeatCells({
    template: SAMPLE_TEMPLATES[0],
    assignments: [{ lab_code: "MMG", pc_number: 12, mist_id: "202314001", access_role: "write" }],
    mySeats: [{ lab_code: "MMG", pc_number: 12, access_role: "write" }],
  });
  assert.equal(indivGrid.mySeatCount, 1);
  assert.equal(indivGrid.occupiedCount, 1);
  const pc12 = indivGrid.cells.find((c) => c.pc_number === 12);
  assert.equal(pc12.isMySeat, true);
  assert.equal(pc12.myRole, "write");

  // Team 3-PC highlight
  const teamGrid = buildLabSeatCells({
    template: SAMPLE_TEMPLATES[1],
    assignments: [
      { lab_code: "IC", pc_number: 5, team_title: "MIST_Alpha", access_role: "write" },
      { lab_code: "IC", pc_number: 6, team_title: "MIST_Alpha", access_role: "read_only" },
      { lab_code: "IC", pc_number: 7, team_title: "MIST_Alpha", access_role: "read_only" },
    ],
    mySeats: [
      { lab_code: "IC", pc_number: 5, access_role: "write", team_title: "MIST_Alpha" },
      { lab_code: "IC", pc_number: 6, access_role: "read_only", team_title: "MIST_Alpha" },
      { lab_code: "IC", pc_number: 7, access_role: "read_only", team_title: "MIST_Alpha" },
    ],
  });
  assert.equal(teamGrid.mySeatCount, 3);
  assert.equal(teamGrid.cells.find((c) => c.pc_number === 5).myRole, "write");
  assert.equal(teamGrid.cells.find((c) => c.pc_number === 6).myRole, "read_only");
  assert.equal(teamGrid.cells.find((c) => c.pc_number === 7).myRole, "read_only");
  assert.equal(teamGrid.cells.find((c) => c.pc_number === 8).assignment, null);

  // Logged-out visitor searching "PC 12"
  const loggedOutSearch = buildLabSeatCells({
    template: SAMPLE_TEMPLATES[0],
    assignments: [{ lab_code: "MMG", pc_number: 12, mist_id: "202314001", access_role: "write" }],
    mySeats: [],
    searchQuery: "PC 12",
  });
  assert.equal(loggedOutSearch.mySeatCount, 0);
  assert.equal(loggedOutSearch.matchCount, 1);
  assert.equal(loggedOutSearch.cells.find((c) => c.pc_number === 12).isSearchMatch, true);
  assert.equal(matchesSeatSearch({ pc_number: 12, label: "PC-12", assignment: { mist_id: "202314001", access_role: "write" } }, "202314001"), true);
});

test("selects initial lab tab favoring the signed-in participant's lab in dual-lab contests", () => {
  assert.equal(pickInitialLabTab([SAMPLE_TEMPLATES[0]], []), "MMG");
  assert.equal(pickInitialLabTab(SAMPLE_TEMPLATES, []), "ALL");
  assert.equal(
    pickInitialLabTab(SAMPLE_TEMPLATES, [{ lab_code: "IC", pc_number: 5 }]),
    "IC",
  );
  assert.equal(
    pickInitialLabTab(SAMPLE_TEMPLATES, [
      { lab_code: "MMG", pc_number: 1 },
      { lab_code: "IC", pc_number: 5 },
    ]),
    "ALL",
  );
});
