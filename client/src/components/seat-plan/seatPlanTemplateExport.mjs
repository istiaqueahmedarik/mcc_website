export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB

export const LAB_OPTIONS = [
  { key: "MMG", label: "MMG Lab", labs: ["MMG"] },
  { key: "IC", label: "IC Lab", labs: ["IC"] },
  { key: "BOTH", label: "Both (MMG + IC)", labs: ["MMG", "IC"] },
];

export const DEFAULT_LAB_TEMPLATES = [
  {
    lab_code: "MMG",
    lab_name: "MMG Lab",
    total_pcs: 40,
    fixed_pcs: Array.from({ length: 40 }, (_, i) => i + 1),
  },
  {
    lab_code: "IC",
    lab_name: "IC Lab",
    total_pcs: 40,
    fixed_pcs: Array.from({ length: 40 }, (_, i) => i + 1),
  },
];

const CANONICAL_LABS = ["MMG", "IC"];

export function normalizeSelectedLabs(input) {
  if (typeof input === "string") {
    const upper = input.trim().toUpperCase();
    if (upper === "BOTH") return ["MMG", "IC"];
    if (upper === "MMG") return ["MMG"];
    if (upper === "IC") return ["IC"];
    return ["MMG"];
  }
  if (Array.isArray(input)) {
    const set = new Set(
      input
        .map((item) => (typeof item === "string" ? item.trim().toUpperCase() : ""))
        .filter((item) => CANONICAL_LABS.includes(item)),
    );
    const ordered = CANONICAL_LABS.filter((code) => set.has(code));
    return ordered.length > 0 ? ordered : ["MMG"];
  }
  return ["MMG"];
}

export function labsToSelectionKey(labs) {
  const normalized = normalizeSelectedLabs(labs);
  if (normalized.length === 2) return "BOTH";
  return normalized[0] || "MMG";
}

export function buildSeatPlanTemplateRows({ mode = "individual", labs = ["MMG"], templates = [] }) {
  const selectedLabs = normalizeSelectedLabs(labs);
  const templateByCode = new Map();

  for (const fallback of DEFAULT_LAB_TEMPLATES) {
    templateByCode.set(fallback.lab_code, fallback);
  }
  if (Array.isArray(templates)) {
    for (const tpl of templates) {
      if (tpl && CANONICAL_LABS.includes(tpl.lab_code) && Array.isArray(tpl.fixed_pcs) && tpl.fixed_pcs.length > 0) {
        templateByCode.set(tpl.lab_code, tpl);
      }
    }
  }

  const isTeam = mode === "team";
  const headers = isTeam
    ? ["lab", "pc_number", "team_title", "access_role"]
    : ["lab", "pc_number", "mist_id"];

  const rows = [];
  for (const labCode of selectedLabs) {
    const tpl = templateByCode.get(labCode);
    const pcs = tpl?.fixed_pcs || [];
    pcs.forEach((pcNumber, index) => {
      if (isTeam) {
        rows.push([labCode, pcNumber, "", index % 3 === 0 ? "write" : "read_only"]);
      } else {
        rows.push([labCode, pcNumber, ""]);
      }
    });
  }

  return { headers, rows, labs: selectedLabs, mode: isTeam ? "team" : "individual" };
}

function escapeCsvCell(value) {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\u0000-\u0020]*[=+\-@]/.test(text)) {
    text = `'${text}`;
  }
  if (/[",\r\n]/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`;
  }
  return text;
}

export function serializeSeatPlanTemplateCsv({ mode = "individual", labs = ["MMG"], templates = [] }) {
  const { headers, rows } = buildSeatPlanTemplateRows({ mode, labs, templates });
  const lines = [headers.map(escapeCsvCell).join(",")];
  for (const row of rows) {
    lines.push(row.map(escapeCsvCell).join(","));
  }
  return `${lines.join("\r\n")}\r\n`;
}

export function buildTemplateFilename({ contestName = "contest", mode = "individual", labs = ["MMG"] }) {
  const slug = String(contestName || "contest")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 40) || "contest";
  const labPart = normalizeSelectedLabs(labs).join("-").toLowerCase();
  const modePart = mode === "team" ? "team" : "individual";
  return `${slug}-${labPart}-${modePart}-seat-template`;
}

export function groupTeamAssignmentsForPreview(assignments = []) {
  const groups = new Map();

  for (const row of Array.isArray(assignments) ? assignments : []) {
    const title = (row.team_title || "Unnamed team").trim();
    const key = title.toLowerCase();
    const existing = groups.get(key) || {
      team_title: title,
      total: 0,
      write_count: 0,
      read_only_count: 0,
      write_seats: [],
      read_only_seats: [],
    };

    const seatLabel = `${row.lab_code} PC-${String(row.pc_number).padStart(2, "0")}`;
    existing.total += 1;
    if (row.access_role === "write") {
      existing.write_count += 1;
      existing.write_seats.push(seatLabel);
    } else {
      existing.read_only_count += 1;
      existing.read_only_seats.push(seatLabel);
    }

    groups.set(key, existing);
  }

  return Array.from(groups.values())
    .map((group) => ({
      ...group,
      is_valid_triple: group.total === 3 && group.write_count === 1 && group.read_only_count === 2,
    }))
    .sort((a, b) => a.team_title.localeCompare(b.team_title));
}

export function formatSeatPlanBadge(summary) {
  if (!summary || !summary.has_seat_plan) return null;
  const labs = normalizeSelectedLabs(summary.labs);
  const labLabel = labs.join(" + ");
  const modeLabel = summary.mode === "team" ? "Team" : "Individual";
  return `${labLabel} • ${modeLabel}`;
}

export function buildPreviewFingerprint({
  mode,
  labs,
  teamCollectionId,
  fileName,
  fileSize,
  fileLastModified,
}) {
  return [
    mode || "",
    normalizeSelectedLabs(labs).join(","),
    teamCollectionId || "",
    fileName || "",
    String(fileSize || 0),
    String(fileLastModified || 0),
  ].join("|");
}
