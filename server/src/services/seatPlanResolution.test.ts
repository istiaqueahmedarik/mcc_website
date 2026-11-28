import { describe, expect, test } from "bun:test";
import {
  buildActiveContestSummaries,
  buildDefaultLabTemplates,
  buildLabNameMap,
  filterAssignmentsForLabs,
  filterTemplatesForLabs,
  isValidContestIdParam,
  normalizeAccessRole,
  normalizeLabCodes,
  resolveIndividualSeats,
  resolveMySeatsForPlan,
  resolveTeamSeats,
  sanitizePublicAssignment,
  sanitizePublicSeatPlan,
  type ContestSeatPlanRecord,
  type SeatAssignmentRecord,
  type TeamMembershipRecord,
} from "./seatPlanTemplateService";

describe("lab templates and lab filtering", () => {
  const defaultTemplates = buildDefaultLabTemplates();

  test("builds pre-built fixed-PC templates for both MMG Lab and IC Lab", () => {
    expect(defaultTemplates.map((t) => t.lab_code)).toEqual(["MMG", "IC"]);
    for (const tpl of defaultTemplates) {
      expect(tpl.total_pcs).toBe(40);
      expect(tpl.fixed_pcs.length).toBe(40);
      expect(tpl.fixed_pcs[0]).toBe(1);
      expect(tpl.fixed_pcs[39]).toBe(40);
      expect(tpl.layout.rows).toBe(5);
      expect(tpl.layout.cols).toBe(8);
      expect(tpl.layout.seats.length).toBe(40);
    }
  });

  test("returns strictly the configured lab templates for MMG, IC, or MMG + IC", () => {
    expect(filterTemplatesForLabs(defaultTemplates, ["MMG"]).map((t) => t.lab_code)).toEqual(["MMG"]);
    expect(filterTemplatesForLabs(defaultTemplates, ["IC"]).map((t) => t.lab_code)).toEqual(["IC"]);
    expect(filterTemplatesForLabs(defaultTemplates, ["IC", "MMG"]).map((t) => t.lab_code)).toEqual([
      "MMG",
      "IC",
    ]);
  });

  test("normalizes lab codes and filters out invalid labs and out-of-scope assignments", () => {
    expect(normalizeLabCodes([" ic ", "MMG", "UNKNOWN", "mmg"])).toEqual(["MMG", "IC"]);

    const mixed: SeatAssignmentRecord[] = [
      { lab_code: "MMG", pc_number: 1, mist_id: "202314001", access_role: "write" },
      { lab_code: "IC", pc_number: 2, mist_id: "202314002", access_role: "write" },
    ];
    expect(filterAssignmentsForLabs(mixed, ["MMG"])).toEqual([mixed[0]]);
    expect(filterAssignmentsForLabs(mixed, ["IC"])).toEqual([mixed[1]]);
  });

  test("normalizes access_role aliases to write or read_only", () => {
    expect(normalizeAccessRole("write")).toBe("write");
    expect(normalizeAccessRole("read_only")).toBe("read_only");
    expect(normalizeAccessRole("readonly")).toBe("read_only");
    expect(normalizeAccessRole("view_only")).toBe("read_only");
    expect(normalizeAccessRole("VIEW-ONLY")).toBe("read_only");
    expect(normalizeAccessRole(undefined)).toBe("write");
  });
});

describe("individual mist_id seat resolution", () => {
  const labNames = buildLabNameMap(buildDefaultLabTemplates());
  const assignments: SeatAssignmentRecord[] = [
    { lab_code: "MMG", pc_number: 12, mist_id: "202314001", access_role: "write" },
    { lab_code: "MMG", pc_number: 13, mist_id: "202314002", access_role: "write" },
  ];

  test("resolves the signed-in student's seat via string or numeric mist_id", () => {
    expect(resolveIndividualSeats(assignments, " 202314001 ", labNames)).toEqual([
      { lab_code: "MMG", lab_name: "MMG Lab", pc_number: 12, access_role: "write" },
    ]);
    expect(resolveIndividualSeats(assignments, 202314001, labNames)).toEqual([
      { lab_code: "MMG", lab_name: "MMG Lab", pc_number: 12, access_role: "write" },
    ]);
  });

  test("returns empty array when student is unassigned or missing mist_id", () => {
    expect(resolveIndividualSeats(assignments, "202314999", labNames)).toEqual([]);
    expect(resolveIndividualSeats(assignments, null, labNames)).toEqual([]);
  });
});

describe("team 3-PC seat resolution", () => {
  const labNames = buildLabNameMap(buildDefaultLabTemplates());
  const teams: TeamMembershipRecord[] = [
    {
      id: "team-alpha-uuid",
      collection_id: "col-9-uuid",
      team_title: "MIST_Alpha",
      member_vjudge_ids: ["alice_vj", "bob_vj", "charlie_vj"],
      approved: true,
    },
    {
      id: "team-other-col-uuid",
      collection_id: "col-99-uuid",
      team_title: "MIST_Alpha",
      member_vjudge_ids: ["outsider_vj"],
      approved: true,
    },
    {
      id: "team-unapproved-uuid",
      collection_id: "col-9-uuid",
      team_title: "MIST_Pending",
      member_vjudge_ids: ["pending_vj"],
      approved: false,
    },
  ];

  const teamAssignments: SeatAssignmentRecord[] = [
    {
      lab_code: "IC",
      pc_number: 7,
      team_id: "team-alpha-uuid",
      team_title: "MIST_Alpha",
      access_role: "read_only",
    },
    {
      lab_code: "IC",
      pc_number: 5,
      team_id: "team-alpha-uuid",
      team_title: "MIST_Alpha",
      access_role: "write",
    },
    {
      lab_code: "IC",
      pc_number: 6,
      team_id: "team-alpha-uuid",
      team_title: "MIST_Alpha",
      access_role: "read_only",
    },
  ];

  test("returns all 3 team PCs (1 write + 2 read_only) for every member of the team", () => {
    for (const member of ["alice_vj", "BOB_VJ ", "charlie_vj"]) {
      const seats = resolveTeamSeats(teamAssignments, member, teams, "col-9-uuid", labNames);
      expect(seats).toEqual([
        {
          lab_code: "IC",
          lab_name: "IC Lab",
          pc_number: 5,
          access_role: "write",
          team_title: "MIST_Alpha",
        },
        {
          lab_code: "IC",
          lab_name: "IC Lab",
          pc_number: 6,
          access_role: "read_only",
          team_title: "MIST_Alpha",
        },
        {
          lab_code: "IC",
          lab_name: "IC Lab",
          pc_number: 7,
          access_role: "read_only",
          team_title: "MIST_Alpha",
        },
      ]);
    }
  });

  test("respects team_collection_id scoping and ignores unapproved teams", () => {
    expect(resolveTeamSeats(teamAssignments, "outsider_vj", teams, "col-9-uuid", labNames)).toEqual(
      [],
    );
    expect(resolveTeamSeats(teamAssignments, "pending_vj", teams, "col-9-uuid", labNames)).toEqual(
      [],
    );
  });

  test("supports fallback matching by team_title when assignment team_id is null", () => {
    const titleOnlyAssignments: SeatAssignmentRecord[] = [
      { lab_code: "IC", pc_number: 5, team_id: null, team_title: "mist_alpha", access_role: "write" },
      { lab_code: "IC", pc_number: 6, team_id: null, team_title: "MIST_Alpha", access_role: "read_only" },
      { lab_code: "IC", pc_number: 7, team_id: null, team_title: "MIST_Alpha", access_role: "read_only" },
    ];
    const seats = resolveTeamSeats(titleOnlyAssignments, "bob_vj", teams, "col-9-uuid", labNames);
    expect(seats.length).toBe(3);
    expect(seats[0].access_role).toBe("write");
    expect(seats[0].pc_number).toBe(5);
    expect(seats.slice(1).map((s) => s.access_role)).toEqual(["read_only", "read_only"]);
  });
});

describe("unauthenticated redaction, PII stripping, and active summaries", () => {
  test("returns empty my_seats for unauthenticated visitors and strips PII fields", () => {
    const plan: ContestSeatPlanRecord = {
      id: "plan-42",
      contest_id: 42,
      mode: "individual",
      labs: ["MMG"],
      team_collection_id: null,
      updated_at: "2026-11-28T17:00:00.000Z",
    };

    const rawRow = {
      lab_code: "MMG",
      pc_number: 12,
      mist_id: "202314001",
      access_role: "write",
      email: "student@mist.ac.bd",
      phone: "01700000000",
      password: "hashed-secret",
    };

    const sanitized = sanitizePublicAssignment(rawRow);
    expect(sanitized).toEqual({
      lab_code: "MMG",
      pc_number: 12,
      mist_id: "202314001",
      access_role: "write",
    });
    expect("email" in sanitized).toBe(false);
    expect("phone" in sanitized).toBe(false);
    expect("password" in sanitized).toBe(false);

    const sanitizedPlan = sanitizePublicSeatPlan({
      ...plan,
      created_by: "admin-uuid",
      email: "admin@mist.ac.bd",
    });
    expect("created_by" in sanitizedPlan).toBe(false);
    expect("email" in sanitizedPlan).toBe(false);

    const unauthSeats = resolveMySeatsForPlan({
      plan,
      assignments: [sanitized],
      user: null,
    });
    expect(unauthSeats).toEqual([]);
  });

  test("builds batched active contest summaries for contests with and without seat plans", () => {
    const indivPlan: ContestSeatPlanRecord = {
      id: "plan-42",
      contest_id: 42,
      mode: "individual",
      labs: ["MMG"],
      team_collection_id: null,
      updated_at: "2026-11-28T17:00:00.000Z",
    };
    const teamPlan: ContestSeatPlanRecord = {
      id: "plan-55",
      contest_id: 55,
      mode: "team",
      labs: ["IC"],
      team_collection_id: "col-9-uuid",
      updated_at: "2026-11-28T17:00:00.000Z",
    };

    const summaries = buildActiveContestSummaries({
      contestIds: [42, 55, 77],
      plansByContestId: new Map([
        ["42", indivPlan],
        ["55", teamPlan],
      ]),
      assignmentsByPlanId: new Map<string, SeatAssignmentRecord[]>([
        ["plan-42", [{ lab_code: "MMG", pc_number: 12, mist_id: "202314001", access_role: "write" }]],
        [
          "plan-55",
          [
            { lab_code: "IC", pc_number: 5, team_id: "t1", team_title: "MIST_Alpha", access_role: "write" },
            { lab_code: "IC", pc_number: 6, team_id: "t1", team_title: "MIST_Alpha", access_role: "read_only" },
            { lab_code: "IC", pc_number: 7, team_id: "t1", team_title: "MIST_Alpha", access_role: "read_only" },
          ],
        ],
      ]),
      user: { id: "u1", mist_id: "202314001", vjudge_id: "bob_vj" },
      teams: [
        {
          id: "t1",
          collection_id: "col-9-uuid",
          team_title: "MIST_Alpha",
          member_vjudge_ids: ["alice_vj", "bob_vj", "charlie_vj"],
          approved: true,
        },
      ],
    });

    expect(summaries["42"].has_seat_plan).toBe(true);
    expect(summaries["42"].my_seats).toEqual([
      { lab_code: "MMG", lab_name: "MMG Lab", pc_number: 12, access_role: "write" },
    ]);

    expect(summaries["55"].has_seat_plan).toBe(true);
    expect(summaries["55"].my_seats.length).toBe(3);

    expect(summaries["77"]).toEqual({
      contest_id: 77,
      has_seat_plan: false,
      mode: null,
      labs: [],
      my_seats: [],
    });
  });

  test("validates contestId path parameter for both integer and UUID IDs", () => {
    expect(isValidContestIdParam("42")).toBe(true);
    expect(isValidContestIdParam("550e8400-e29b-41d4-a716-446655440000")).toBe(true);
    expect(isValidContestIdParam("0")).toBe(false);
    expect(isValidContestIdParam("-5")).toBe(false);
    expect(isValidContestIdParam("not-a-valid-id")).toBe(false);
    expect(isValidContestIdParam("")).toBe(false);
  });
});
