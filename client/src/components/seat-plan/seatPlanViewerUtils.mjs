export const DEFAULT_LAB_NAMES = {
  MMG: "MMG Lab",
  IC: "IC Lab",
};

const CANONICAL_LABS = ["MMG", "IC"];

function normalizeLabsList(labs) {
  if (!Array.isArray(labs)) return [];
  const set = new Set(
    labs
      .map((l) => (typeof l === "string" ? l.trim().toUpperCase() : ""))
      .filter((l) => CANONICAL_LABS.includes(l)),
  );
  return CANONICAL_LABS.filter((code) => set.has(code));
}

function buildFallbackLayout(fixedPcs) {
  const pcs =
    Array.isArray(fixedPcs) && fixedPcs.length > 0
      ? fixedPcs
      : Array.from({ length: 40 }, (_, i) => i + 1);
  const cols = 8;
  const rows = Math.max(1, Math.ceil(pcs.length / cols));
  return {
    rows,
    cols,
    aisle_after_cols: [4],
    orientation: "front-top",
    seats: pcs.map((pc, idx) => ({
      pc_number: Number(pc),
      row: Math.floor(idx / cols) + 1,
      col: (idx % cols) + 1,
      label: `PC-${String(pc).padStart(2, "0")}`,
    })),
  };
}

/**
 * Strictly returns only the lab templates configured on seatPlan.labs in canonical order.
 */
export function getConfiguredLabTemplates(seatPlan, templates = []) {
  const configuredLabs = normalizeLabsList(seatPlan?.labs);
  if (configuredLabs.length === 0) return [];

  const templateMap = new Map();
  for (const tpl of Array.isArray(templates) ? templates : []) {
    if (tpl && CANONICAL_LABS.includes(tpl.lab_code)) {
      templateMap.set(tpl.lab_code, tpl);
    }
  }

  return configuredLabs.map((labCode) => {
    const found = templateMap.get(labCode);
    const fixedPcs =
      Array.isArray(found?.fixed_pcs) && found.fixed_pcs.length > 0
        ? found.fixed_pcs.map((n) => Number(n)).filter((n) => Number.isInteger(n) && n > 0)
        : Array.from({ length: 40 }, (_, i) => i + 1);

    const layout =
      found?.layout && Array.isArray(found.layout.seats) && found.layout.seats.length > 0
        ? found.layout
        : buildFallbackLayout(fixedPcs);

    return {
      lab_code: labCode,
      lab_name: found?.lab_name || DEFAULT_LAB_NAMES[labCode],
      total_pcs: Number(found?.total_pcs) || fixedPcs.length,
      fixed_pcs: fixedPcs,
      layout,
    };
  });
}

function compareSeats(a, b) {
  const roleA = a.access_role === "write" ? 0 : 1;
  const roleB = b.access_role === "write" ? 0 : 1;
  if (roleA !== roleB) return roleA - roleB;
  const labA = a.lab_code === "MMG" ? 0 : 1;
  const labB = b.lab_code === "MMG" ? 0 : 1;
  if (labA !== labB) return labA - labB;
  return Number(a.pc_number) - Number(b.pc_number);
}

/**
 * Formats the logged-in inline seat summary displayed alongside CountdownTimer on MCCContestCard.
 */
export function formatInlineSeatSummary(summary) {
  if (!summary?.has_seat_plan || !Array.isArray(summary.my_seats) || summary.my_seats.length === 0) {
    return null;
  }

  const sortedSeats = [...summary.my_seats].sort(compareSeats);
  const mode = summary.mode === "team" ? "team" : "individual";

  if (mode === "individual") {
    const items = sortedSeats.map((seat) => {
      const labName = seat.lab_name || DEFAULT_LAB_NAMES[seat.lab_code] || seat.lab_code;
      return {
        lab_code: seat.lab_code,
        lab_name: labName,
        pc_number: Number(seat.pc_number),
        access_role: seat.access_role === "read_only" ? "read_only" : "write",
        text: `${labName} • PC ${seat.pc_number}`,
      };
    });
    return {
      mode: "individual",
      primaryText: items.map((i) => i.text).join(", "),
      seats: items,
    };
  }

  // Team mode: group by lab while preserving Write before Read-only order
  const teamTitle = sortedSeats.find((s) => s.team_title)?.team_title || "Your Team";
  const labGroupsMap = new Map();

  for (const seat of sortedSeats) {
    const labCode = seat.lab_code;
    const labName = seat.lab_name || DEFAULT_LAB_NAMES[labCode] || labCode;
    const existing = labGroupsMap.get(labCode) || {
      lab_code: labCode,
      lab_name: labName,
      seats: [],
    };
    const isWrite = seat.access_role === "write";
    existing.seats.push({
      lab_code: labCode,
      lab_name: labName,
      pc_number: Number(seat.pc_number),
      access_role: isWrite ? "write" : "read_only",
      roleLabel: isWrite ? "Write" : "Read-only",
    });
    labGroupsMap.set(labCode, existing);
  }

  const labGroups = CANONICAL_LABS.filter((code) => labGroupsMap.has(code)).map((code) =>
    labGroupsMap.get(code),
  );

  return {
    mode: "team",
    teamTitle,
    labGroups,
    seats: sortedSeats,
  };
}

/**
 * Matches a seat cell against a user search query (roll ID, team name, PC number, or role).
 */
export function matchesSeatSearch(cell, rawQuery) {
  const query = typeof rawQuery === "string" ? rawQuery.trim().toLowerCase() : "";
  if (!query) return false;

  const pcNum = String(cell.pc_number);
  const pcPadded = pcNum.padStart(2, "0");
  const pcTokens = [
    pcNum,
    `pc ${pcNum}`,
    `pc-${pcNum}`,
    `pc${pcNum}`,
    `pc ${pcPadded}`,
    `pc-${pcPadded}`,
    `pc${pcPadded}`,
    (cell.label || "").toLowerCase(),
  ];

  if (pcTokens.some((tok) => tok === query || (query.length >= 2 && tok.includes(query)))) {
    return true;
  }

  if (cell.assignment) {
    const mistId = String(cell.assignment.mist_id || "").toLowerCase();
    const teamTitle = String(cell.assignment.team_title || "").toLowerCase();
    const roleLabel = cell.assignment.access_role === "write" ? "write" : "read-only";
    if (mistId && mistId.includes(query)) return true;
    if (teamTitle && teamTitle.includes(query)) return true;
    if (roleLabel.includes(query)) return true;
  }

  return false;
}

/**
 * Builds renderable cell descriptors for a single lab grid.
 */
export function buildLabSeatCells({ template, assignments = [], mySeats = [], searchQuery = "" }) {
  const labCode = template.lab_code;
  const assignmentByPc = new Map();
  for (const item of Array.isArray(assignments) ? assignments : []) {
    if (item && item.lab_code === labCode) {
      assignmentByPc.set(Number(item.pc_number), item);
    }
  }

  const mySeatByPc = new Map();
  for (const item of Array.isArray(mySeats) ? mySeats : []) {
    if (item && item.lab_code === labCode) {
      mySeatByPc.set(Number(item.pc_number), item);
    }
  }

  const layout = template.layout || buildFallbackLayout(template.fixed_pcs);
  const rawSeats = Array.isArray(layout.seats) ? layout.seats : [];
  const hasQuery = typeof searchQuery === "string" && searchQuery.trim().length > 0;

  let occupiedCount = 0;
  let matchCount = 0;
  let mySeatCount = 0;

  const cells = rawSeats.map((coord) => {
    const pcNumber = Number(coord.pc_number);
    const assignment = assignmentByPc.get(pcNumber) || null;
    const mySeat = mySeatByPc.get(pcNumber) || null;
    const isMySeat = Boolean(mySeat);
    const myRole = isMySeat
      ? mySeat.access_role === "read_only"
        ? "read_only"
        : "write"
      : null;

    if (assignment) occupiedCount += 1;
    if (isMySeat) mySeatCount += 1;

    const cell = {
      lab_code: labCode,
      pc_number: pcNumber,
      row: Number(coord.row) || 1,
      col: Number(coord.col) || 1,
      label: coord.label || `PC-${String(pcNumber).padStart(2, "0")}`,
      assignment,
      isMySeat,
      myRole,
      isSearchMatch: false,
    };

    if (hasQuery && matchesSeatSearch(cell, searchQuery)) {
      cell.isSearchMatch = true;
      matchCount += 1;
    }

    return cell;
  });

  return {
    lab_code: labCode,
    lab_name: template.lab_name || DEFAULT_LAB_NAMES[labCode],
    rows: Number(layout.rows) || 1,
    cols: Number(layout.cols) || 8,
    aisleAfterCols: Array.isArray(layout.aisle_after_cols) ? layout.aisle_after_cols : [],
    cells,
    occupiedCount,
    totalCount: cells.length,
    matchCount,
    mySeatCount,
  };
}

export function pickInitialLabTab(configuredTemplates = [], mySeats = []) {
  if (!Array.isArray(configuredTemplates) || configuredTemplates.length === 0) return "MMG";
  if (configuredTemplates.length === 1) return configuredTemplates[0].lab_code;

  const myLabs = new Set((Array.isArray(mySeats) ? mySeats : []).map((s) => s.lab_code));
  if (myLabs.size === 1) {
    const [onlyLab] = myLabs;
    if (configuredTemplates.some((t) => t.lab_code === onlyLab)) {
      return onlyLab;
    }
  }
  return "ALL";
}
