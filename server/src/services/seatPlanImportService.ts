import { inflateRawSync } from "node:zlib";
import {
  DEFAULT_LAB_NAMES,
  isLabCode,
  normalizeLabCodes,
  normalizeMistIdKey,
  normalizeTeamTitleKey,
  type ContestSeatMode,
  type LabCode,
  type LabSeatTemplate,
  type SeatAccessRole,
} from "./seatPlanTemplateService";

export const MAX_SEAT_PLAN_UPLOAD_BYTES = 2 * 1024 * 1024; // 2 MB
export const MAX_XLSX_UNCOMPRESSED_BYTES = 8 * 1024 * 1024; // 8 MB ZIP-bomb cap
export const MAX_XLSX_ENTRIES = 128;
export const MAX_SEAT_PLAN_IMPORT_ROWS = 500;

export interface SeatPlanValidationError {
  row: number;
  column?: string;
  message: string;
}

export interface ValidatedSeatAssignment {
  lab_code: LabCode;
  pc_number: number;
  mist_id: string | null;
  team_id: string | null;
  team_title: string | null;
  access_role: SeatAccessRole;
}

export interface SeatPlanImportSummary {
  total_pcs: number;
  by_lab: Record<string, number>;
  write_count: number;
  read_only_count: number;
  teams_count: number;
}

export interface SeatPlanImportResult {
  valid: boolean;
  summary: SeatPlanImportSummary;
  assignments: ValidatedSeatAssignment[];
  errors: SeatPlanValidationError[];
}

export interface CollectionTeamLookup {
  id: string;
  team_title: string;
}

export interface ParsedSheetRow {
  rowNumber: number;
  cells: string[];
}

export class SeatPlanParseError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SeatPlanParseError";
  }
}

const HEADER_ALIASES: Record<string, string[]> = {
  lab: ["lab", "lab_code", "venue"],
  pc_number: ["pc_number", "pc", "pc_no", "seat", "seat_number"],
  mist_id: ["mist_id", "student_id", "roll", "roll_no"],
  team_title: ["team_title", "team", "team_name"],
  access_role: ["access_role", "role", "pc_role", "access"],
};

const STRICT_WRITE_ROLES = new Set(["write"]);
const STRICT_READ_ONLY_ROLES = new Set(["read_only", "readonly", "view_only", "viewonly"]);

function normalizeHeaderName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
}

function parseStrictAccessRole(raw: string): SeatAccessRole | null {
  const normalized = raw.trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (!normalized) return null;
  if (STRICT_WRITE_ROLES.has(normalized)) return "write";
  if (STRICT_READ_ONLY_ROLES.has(normalized)) return "read_only";
  return null;
}

function decodeXmlEntities(value: string): string {
  return value.replace(
    /&(amp|lt|gt|quot|apos|#(\d+)|#x([0-9a-fA-F]+));/g,
    (match, named, dec, hex) => {
      if (named === "amp") return "&";
      if (named === "lt") return "<";
      if (named === "gt") return ">";
      if (named === "quot") return '"';
      if (named === "apos") return "'";
      if (dec) {
        const code = Number.parseInt(dec, 10);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      if (hex) {
        const code = Number.parseInt(hex, 16);
        return Number.isFinite(code) ? String.fromCodePoint(code) : match;
      }
      return match;
    },
  );
}

function columnLettersToIndex(letters: string): number {
  let index = 0;
  for (let i = 0; i < letters.length; i += 1) {
    const code = letters.charCodeAt(i);
    if (code >= 65 && code <= 90) {
      index = index * 26 + (code - 64);
    } else if (code >= 97 && code <= 122) {
      index = index * 26 + (code - 96);
    }
  }
  return Math.max(0, index - 1);
}

export function parseCsvRows(input: string | Uint8Array): ParsedSheetRow[] {
  const bytes =
    typeof input === "string" ? new TextEncoder().encode(input) : input;
  if (bytes.byteLength > MAX_SEAT_PLAN_UPLOAD_BYTES) {
    throw new SeatPlanParseError(
      `Uploaded file exceeds the maximum allowed size of ${MAX_SEAT_PLAN_UPLOAD_BYTES / (1024 * 1024)} MB`,
    );
  }

  let text = typeof input === "string" ? input : new TextDecoder("utf-8").decode(bytes);
  if (text.startsWith("\uFEFF")) {
    text = text.slice(1);
  }

  const rows: ParsedSheetRow[] = [];
  let currentCells: string[] = [];
  let currentField = "";
  let inQuotes = false;
  let rowStartLine = 1;
  let currentLine = 1;

  const flushRow = () => {
    currentCells.push(currentField);
    const hasContent = currentCells.some((cell) => cell.trim() !== "");
    if (hasContent) {
      rows.push({ rowNumber: rowStartLine, cells: currentCells });
    }
    currentCells = [];
    currentField = "";
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        if (ch === "\n") currentLine += 1;
        currentField += ch;
      }
      continue;
    }

    if (ch === '"' && currentField === "") {
      inQuotes = true;
      continue;
    }

    if (ch === ",") {
      currentCells.push(currentField);
      currentField = "";
      continue;
    }

    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") {
        i += 1;
      }
      flushRow();
      currentLine += 1;
      rowStartLine = currentLine;
      if (rows.length > MAX_SEAT_PLAN_IMPORT_ROWS + 1) {
        throw new SeatPlanParseError(
          `Uploaded file exceeds the maximum limit of ${MAX_SEAT_PLAN_IMPORT_ROWS} data rows`,
        );
      }
      continue;
    }

    currentField += ch;
  }

  if (inQuotes) {
    throw new SeatPlanParseError(`Malformed CSV: unclosed quote on row ${rowStartLine}`);
  }

  if (currentField !== "" || currentCells.length > 0) {
    flushRow();
  }

  if (rows.length > MAX_SEAT_PLAN_IMPORT_ROWS + 1) {
    throw new SeatPlanParseError(
      `Uploaded file exceeds the maximum limit of ${MAX_SEAT_PLAN_IMPORT_ROWS} data rows`,
    );
  }

  return rows;
}

interface ZipEntry {
  name: string;
  compressionMethod: number;
  compressedSize: number;
  uncompressedSize: number;
  localHeaderOffset: number;
}

function readZipEntries(buffer: Uint8Array): Map<string, Uint8Array> {
  if (buffer.byteLength < 22) {
    throw new SeatPlanParseError("Malformed .xlsx file: file is too small to be a valid workbook");
  }
  if (
    buffer[0] !== 0x50 ||
    buffer[1] !== 0x4b ||
    buffer[2] !== 0x03 ||
    buffer[3] !== 0x04
  ) {
    throw new SeatPlanParseError("Malformed .xlsx file: invalid ZIP header");
  }

  const view = new DataView(buffer.buffer, buffer.byteOffset, buffer.byteLength);

  // Locate End of Central Directory (EOCD) signature 0x06054b50
  const minEocdOffset = Math.max(0, buffer.byteLength - 65557);
  let eocdOffset = -1;
  for (let offset = buffer.byteLength - 22; offset >= minEocdOffset; offset -= 1) {
    if (view.getUint32(offset, true) === 0x06054b50) {
      eocdOffset = offset;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new SeatPlanParseError("Malformed .xlsx file: missing ZIP central directory");
  }

  const totalEntries = view.getUint16(eocdOffset + 10, true);
  const centralDirSize = view.getUint32(eocdOffset + 12, true);
  const centralDirOffset = view.getUint32(eocdOffset + 16, true);

  if (totalEntries > MAX_XLSX_ENTRIES) {
    throw new SeatPlanParseError("Malformed .xlsx file: too many archive entries");
  }
  if (centralDirOffset + centralDirSize > buffer.byteLength) {
    throw new SeatPlanParseError("Malformed .xlsx file: corrupted ZIP directory bounds");
  }

  const decoder = new TextDecoder("utf-8");
  const entries: ZipEntry[] = [];
  let cursor = centralDirOffset;

  for (let i = 0; i < totalEntries; i += 1) {
    if (cursor + 46 > buffer.byteLength || view.getUint32(cursor, true) !== 0x02014b50) {
      throw new SeatPlanParseError("Malformed .xlsx file: invalid central directory entry");
    }

    const compressionMethod = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const uncompressedSize = view.getUint32(cursor + 24, true);
    const fileNameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);

    const nameStart = cursor + 46;
    const nameEnd = nameStart + fileNameLen;
    if (nameEnd > buffer.byteLength) {
      throw new SeatPlanParseError("Malformed .xlsx file: truncated entry name");
    }

    const name = decoder.decode(buffer.subarray(nameStart, nameEnd));
    entries.push({
      name,
      compressionMethod,
      compressedSize,
      uncompressedSize,
      localHeaderOffset,
    });

    cursor = nameEnd + extraLen + commentLen;
  }

  // Only extract the XML entries needed for reading the first worksheet
  const files = new Map<string, Uint8Array>();
  let totalUncompressed = 0;

  for (const entry of entries) {
    const normalizedName = entry.name.replace(/^\/+/, "");
    const needed =
      normalizedName === "xl/sharedStrings.xml" ||
      normalizedName === "xl/workbook.xml" ||
      normalizedName === "xl/_rels/workbook.xml.rels" ||
      normalizedName.startsWith("xl/worksheets/");
    if (!needed) continue;

    if (entry.uncompressedSize > MAX_XLSX_UNCOMPRESSED_BYTES) {
      throw new SeatPlanParseError("Malformed .xlsx file: uncompressed worksheet exceeds safety limit");
    }

    totalUncompressed += entry.uncompressedSize;
    if (totalUncompressed > MAX_XLSX_UNCOMPRESSED_BYTES) {
      throw new SeatPlanParseError("Malformed .xlsx file: uncompressed archive exceeds safety limit");
    }

    const lh = entry.localHeaderOffset;
    if (lh + 30 > buffer.byteLength || view.getUint32(lh, true) !== 0x04034b50) {
      throw new SeatPlanParseError("Malformed .xlsx file: invalid local file header");
    }

    const lhNameLen = view.getUint16(lh + 26, true);
    const lhExtraLen = view.getUint16(lh + 28, true);
    const dataStart = lh + 30 + lhNameLen + lhExtraLen;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > buffer.byteLength) {
      throw new SeatPlanParseError("Malformed .xlsx file: truncated compressed entry");
    }

    const compressed = buffer.subarray(dataStart, dataEnd);
    let content: Uint8Array;

    if (entry.compressionMethod === 0) {
      content = compressed;
    } else if (entry.compressionMethod === 8) {
      try {
        content = inflateRawSync(compressed, {
          maxOutputLength: MAX_XLSX_UNCOMPRESSED_BYTES,
        });
      } catch {
        throw new SeatPlanParseError("Malformed .xlsx file: failed to decompress worksheet data");
      }
    } else {
      throw new SeatPlanParseError("Malformed .xlsx file: unsupported ZIP compression method");
    }

    files.set(normalizedName, content);
  }

  return files;
}

function parseSharedStringsXml(xml: string): string[] {
  const strings: string[] = [];
  const siRegex = /<si\b[^>]*>([\s\S]*?)<\/si>/g;
  const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;

  let siMatch: RegExpExecArray | null;
  while ((siMatch = siRegex.exec(xml)) !== null) {
    const siBody = siMatch[1];
    let combined = "";
    tRegex.lastIndex = 0;
    let tMatch: RegExpExecArray | null;
    while ((tMatch = tRegex.exec(siBody)) !== null) {
      combined += decodeXmlEntities(tMatch[1]);
    }
    strings.push(combined);
  }
  return strings;
}

function resolveFirstWorksheetPath(files: Map<string, Uint8Array>): string | null {
  const decoder = new TextDecoder("utf-8");
  const workbookBytes = files.get("xl/workbook.xml");
  const relsBytes = files.get("xl/_rels/workbook.xml.rels");

  if (workbookBytes && relsBytes) {
    const workbookXml = decoder.decode(workbookBytes);
    const relsXml = decoder.decode(relsBytes);
    const sheetMatch = workbookXml.match(/<sheet\b[^>]*\br:id="([^"]+)"/);
    if (sheetMatch) {
      const targetId = sheetMatch[1];
      const relRegex = /<Relationship\b([^>]+)\/>/g;
      let relMatch: RegExpExecArray | null;
      while ((relMatch = relRegex.exec(relsXml)) !== null) {
        const attrs = relMatch[1];
        const idMatch = attrs.match(/\bId="([^"]+)"/);
        const targetMatch = attrs.match(/\bTarget="([^"]+)"/);
        if (idMatch && targetMatch && idMatch[1] === targetId) {
          const rawTarget = targetMatch[1].replace(/^\/+/, "");
          const fullPath = rawTarget.startsWith("xl/") ? rawTarget : `xl/${rawTarget}`;
          if (files.has(fullPath)) return fullPath;
        }
      }
    }
  }

  if (files.has("xl/worksheets/sheet1.xml")) {
    return "xl/worksheets/sheet1.xml";
  }

  for (const key of files.keys()) {
    if (key.startsWith("xl/worksheets/") && key.endsWith(".xml")) {
      return key;
    }
  }

  return null;
}

export function parseXlsxRows(buffer: Uint8Array): ParsedSheetRow[] {
  if (buffer.byteLength > MAX_SEAT_PLAN_UPLOAD_BYTES) {
    throw new SeatPlanParseError(
      `Uploaded file exceeds the maximum allowed size of ${MAX_SEAT_PLAN_UPLOAD_BYTES / (1024 * 1024)} MB`,
    );
  }

  const files = readZipEntries(buffer);
  const decoder = new TextDecoder("utf-8");
  const sharedStringsBytes = files.get("xl/sharedStrings.xml");
  const sharedStrings = sharedStringsBytes
    ? parseSharedStringsXml(decoder.decode(sharedStringsBytes))
    : [];

  const sheetPath = resolveFirstWorksheetPath(files);
  if (!sheetPath) {
    throw new SeatPlanParseError("Malformed .xlsx file: no worksheet found in workbook");
  }

  const sheetXml = decoder.decode(files.get(sheetPath)!);
  const rows: ParsedSheetRow[] = [];
  const rowRegex = /<row\b([^>]*)>([\s\S]*?)<\/row>/g;
  const cellRegex = /<c\b([^>]*)(?:\/>|>([\s\S]*?)<\/c>)/g;

  let fallbackRowNum = 0;
  let rowMatch: RegExpExecArray | null;

  while ((rowMatch = rowRegex.exec(sheetXml)) !== null) {
    fallbackRowNum += 1;
    const rowAttrs = rowMatch[1];
    const rowBody = rowMatch[2];
    const rAttr = rowAttrs.match(/\br="(\d+)"/);
    const rowNumber = rAttr ? Number.parseInt(rAttr[1], 10) : fallbackRowNum;

    const cells: string[] = [];
    let nextColIndex = 0;
    cellRegex.lastIndex = 0;

    let cellMatch: RegExpExecArray | null;
    while ((cellMatch = cellRegex.exec(rowBody)) !== null) {
      const cellAttrs = cellMatch[1];
      const cellBody = cellMatch[2] || "";

      const refMatch = cellAttrs.match(/\br="([A-Za-z]+)\d+"/);
      const colIndex = refMatch ? columnLettersToIndex(refMatch[1]) : nextColIndex;
      nextColIndex = colIndex + 1;

      const typeMatch = cellAttrs.match(/\bt="([^"]+)"/);
      const cellType = typeMatch ? typeMatch[1] : "";

      let value = "";
      if (cellType === "inlineStr") {
        const tRegex = /<t\b[^>]*>([\s\S]*?)<\/t>/g;
        let tMatch: RegExpExecArray | null;
        while ((tMatch = tRegex.exec(cellBody)) !== null) {
          value += decodeXmlEntities(tMatch[1]);
        }
      } else {
        const vMatch = cellBody.match(/<v\b[^>]*>([\s\S]*?)<\/v>/);
        const rawVal = vMatch ? decodeXmlEntities(vMatch[1]) : "";
        if (cellType === "s") {
          const idx = Number.parseInt(rawVal, 10);
          value = Number.isInteger(idx) && idx >= 0 && idx < sharedStrings.length
            ? sharedStrings[idx]
            : "";
        } else {
          value = rawVal;
        }
      }

      while (cells.length < colIndex) {
        cells.push("");
      }
      cells[colIndex] = value;
    }

    if (cells.some((cell) => cell.trim() !== "")) {
      rows.push({ rowNumber, cells });
      if (rows.length > MAX_SEAT_PLAN_IMPORT_ROWS + 1) {
        throw new SeatPlanParseError(
          `Uploaded file exceeds the maximum limit of ${MAX_SEAT_PLAN_IMPORT_ROWS} data rows`,
        );
      }
    }
  }

  return rows;
}

export function parseSeatPlanFile(params: {
  bytes: Uint8Array;
  filename?: string;
  mimeType?: string;
}): ParsedSheetRow[] {
  const { bytes, filename = "", mimeType = "" } = params;
  if (bytes.byteLength === 0) {
    throw new SeatPlanParseError("Uploaded file is empty");
  }
  if (bytes.byteLength > MAX_SEAT_PLAN_UPLOAD_BYTES) {
    throw new SeatPlanParseError(
      `Uploaded file exceeds the maximum allowed size of ${MAX_SEAT_PLAN_UPLOAD_BYTES / (1024 * 1024)} MB`,
    );
  }

  const lowerName = filename.trim().toLowerCase();
  const lowerMime = mimeType.trim().toLowerCase();
  const hasZipSignature =
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    bytes[2] === 0x03 &&
    bytes[3] === 0x04;

  const isXlsx =
    lowerName.endsWith(".xlsx") ||
    lowerMime.includes("spreadsheetml") ||
    hasZipSignature;

  if (lowerName && !lowerName.endsWith(".csv") && !lowerName.endsWith(".xlsx")) {
    throw new SeatPlanParseError("Unsupported file format. Please upload a .csv or .xlsx file");
  }

  return isXlsx ? parseXlsxRows(bytes) : parseCsvRows(bytes);
}

function emptySummary(configuredLabs: readonly LabCode[]): SeatPlanImportSummary {
  const byLab: Record<string, number> = {};
  for (const lab of configuredLabs) {
    byLab[lab] = 0;
  }
  return {
    total_pcs: 0,
    by_lab: byLab,
    write_count: 0,
    read_only_count: 0,
    teams_count: 0,
  };
}

function findColumnIndex(headers: string[], canonical: keyof typeof HEADER_ALIASES): number {
  const aliases = HEADER_ALIASES[canonical];
  for (let i = 0; i < headers.length; i += 1) {
    if (aliases.includes(headers[i])) return i;
  }
  return -1;
}

export function validateSeatPlanRows(params: {
  rows: readonly ParsedSheetRow[];
  mode: ContestSeatMode;
  labs: readonly LabCode[];
  templates: readonly LabSeatTemplate[];
  collectionTeams?: readonly CollectionTeamLookup[] | null;
}): SeatPlanImportResult {
  const configuredLabs = normalizeLabCodes(params.labs);
  const errors: SeatPlanValidationError[] = [];

  if (configuredLabs.length === 0) {
    return {
      valid: false,
      summary: emptySummary([]),
      assignments: [],
      errors: [{ row: 1, column: "lab", message: "At least one valid lab (MMG or IC) must be configured" }],
    };
  }

  if (params.rows.length === 0) {
    return {
      valid: false,
      summary: emptySummary(configuredLabs),
      assignments: [],
      errors: [{ row: 1, message: "Uploaded file is empty" }],
    };
  }

  const headerRow = params.rows[0];
  const normalizedHeaders = headerRow.cells.map(normalizeHeaderName);
  const labCol = findColumnIndex(normalizedHeaders, "lab");
  const pcCol = findColumnIndex(normalizedHeaders, "pc_number");
  const mistIdCol = findColumnIndex(normalizedHeaders, "mist_id");
  const teamTitleCol = findColumnIndex(normalizedHeaders, "team_title");
  const accessRoleCol = findColumnIndex(normalizedHeaders, "access_role");

  if (pcCol === -1) {
    errors.push({
      row: headerRow.rowNumber,
      column: "pc_number",
      message: 'Missing required column "pc_number"',
    });
  }
  if (configuredLabs.length > 1 && labCol === -1) {
    errors.push({
      row: headerRow.rowNumber,
      column: "lab",
      message: 'Missing required column "lab" when both MMG and IC labs are selected',
    });
  }
  if (params.mode === "individual" && mistIdCol === -1) {
    errors.push({
      row: headerRow.rowNumber,
      column: "mist_id",
      message: 'Missing required column "mist_id" for individual mode',
    });
  }
  if (params.mode === "team") {
    if (teamTitleCol === -1) {
      errors.push({
        row: headerRow.rowNumber,
        column: "team_title",
        message: 'Missing required column "team_title" for team mode',
      });
    }
    if (accessRoleCol === -1) {
      errors.push({
        row: headerRow.rowNumber,
        column: "access_role",
        message: 'Missing required column "access_role" for team mode',
      });
    }
  }

  if (errors.length > 0) {
    return {
      valid: false,
      summary: emptySummary(configuredLabs),
      assignments: [],
      errors,
    };
  }

  const dataRows = params.rows.slice(1);
  if (dataRows.length === 0) {
    return {
      valid: false,
      summary: emptySummary(configuredLabs),
      assignments: [],
      errors: [{ row: headerRow.rowNumber, message: "Uploaded file contains no seat assignment rows" }],
    };
  }

  const templateMap = new Map<LabCode, { labName: string; fixedPcs: Set<number> }>();
  for (const tpl of params.templates) {
    if (isLabCode(tpl.lab_code)) {
      templateMap.set(tpl.lab_code, {
        labName: tpl.lab_name || DEFAULT_LAB_NAMES[tpl.lab_code],
        fixedPcs: new Set(tpl.fixed_pcs),
      });
    }
  }

  const configuredLabSet = new Set<LabCode>(configuredLabs);
  const collectionTeamMap = params.collectionTeams
    ? new Map<string, CollectionTeamLookup>(
        params.collectionTeams
          .map((t) => {
            const key = normalizeTeamTitleKey(t.team_title);
            return key ? ([key, t] as const) : null;
          })
          .filter((entry): entry is readonly [string, CollectionTeamLookup] => entry !== null),
      )
    : null;

  const seenPcs = new Map<string, number>();
  const seenMistIds = new Map<string, number>();
  const teamGroups = new Map<
    string,
    {
      displayTitle: string;
      firstRow: number;
      writeCount: number;
      readOnlyCount: number;
      total: number;
    }
  >();

  const assignments: ValidatedSeatAssignment[] = [];

  for (const dataRow of dataRows) {
    const rowNum = dataRow.rowNumber;
    const rawLab = labCol >= 0 ? (dataRow.cells[labCol] ?? "").trim() : "";
    const rawPc = (dataRow.cells[pcCol] ?? "").trim();

    // 1. Validate lab
    let labCode: LabCode | null = null;
    if (!rawLab) {
      if (configuredLabs.length === 1) {
        labCode = configuredLabs[0];
      } else {
        errors.push({
          row: rowNum,
          column: "lab",
          message: 'Lab is required when both "MMG" and "IC" labs are selected',
        });
      }
    } else {
      const upperLab = rawLab.toUpperCase();
      if (!isLabCode(upperLab) || !configuredLabSet.has(upperLab)) {
        errors.push({
          row: rowNum,
          column: "lab",
          message: `Lab "${rawLab}" is not in the configured labs (${configuredLabs.join(", ")})`,
        });
      } else {
        labCode = upperLab;
      }
    }

    // 2. Validate pc_number against fixed_pcs template
    let pcNumber: number | null = null;
    if (!/^\d+$/.test(rawPc)) {
      errors.push({
        row: rowNum,
        column: "pc_number",
        message: `Invalid pc_number "${rawPc}"; expected a positive integer`,
      });
    } else {
      const parsedPc = Number.parseInt(rawPc, 10);
      if (!Number.isInteger(parsedPc) || parsedPc <= 0) {
        errors.push({
          row: rowNum,
          column: "pc_number",
          message: `Invalid pc_number "${rawPc}"; expected a positive integer`,
        });
      } else if (labCode) {
        const tpl = templateMap.get(labCode);
        if (!tpl || !tpl.fixedPcs.has(parsedPc)) {
          const labName = tpl?.labName || DEFAULT_LAB_NAMES[labCode];
          errors.push({
            row: rowNum,
            column: "pc_number",
            message: `Unknown fixed PC number ${parsedPc} for ${labName}`,
          });
        } else {
          pcNumber = parsedPc;
        }
      }
    }

    // 3. Check duplicate (lab_code, pc_number)
    let isDuplicatePc = false;
    if (labCode && pcNumber !== null) {
      const pcKey = `${labCode}:${pcNumber}`;
      const existingRow = seenPcs.get(pcKey);
      if (existingRow !== undefined) {
        isDuplicatePc = true;
        const labName = templateMap.get(labCode)?.labName || DEFAULT_LAB_NAMES[labCode];
        errors.push({
          row: rowNum,
          column: "pc_number",
          message: `Duplicate PC assignment: ${labName} PC ${pcNumber} is already assigned on row ${existingRow}`,
        });
      } else {
        seenPcs.set(pcKey, rowNum);
      }
    }

    // 4. Mode-specific validation
    if (params.mode === "individual") {
      const rawMistId = (dataRow.cells[mistIdCol] ?? "").trim();
      const mistKey = normalizeMistIdKey(rawMistId);
      let mistValid = true;

      if (!mistKey) {
        mistValid = false;
        errors.push({
          row: rowNum,
          column: "mist_id",
          message: "mist_id is required in individual mode",
        });
      } else {
        const prevMistRow = seenMistIds.get(mistKey);
        if (prevMistRow !== undefined) {
          mistValid = false;
          errors.push({
            row: rowNum,
            column: "mist_id",
            message: `Duplicate mist_id "${rawMistId}" is already assigned on row ${prevMistRow}`,
          });
        } else {
          seenMistIds.set(mistKey, rowNum);
        }
      }

      if (labCode && pcNumber !== null && !isDuplicatePc && mistValid) {
        assignments.push({
          lab_code: labCode,
          pc_number: pcNumber,
          mist_id: rawMistId,
          team_id: null,
          team_title: null,
          access_role: "write",
        });
      }
    } else {
      const rawTeamTitle = (dataRow.cells[teamTitleCol] ?? "").trim();
      const rawAccessRole = (dataRow.cells[accessRoleCol] ?? "").trim();
      const teamKey = normalizeTeamTitleKey(rawTeamTitle);
      const parsedRole = parseStrictAccessRole(rawAccessRole);

      let teamValid = true;
      let resolvedTeamId: string | null = null;
      let resolvedTeamTitle = rawTeamTitle;

      if (!teamKey) {
        teamValid = false;
        errors.push({
          row: rowNum,
          column: "team_title",
          message: "team_title is required in team mode",
        });
      } else if (collectionTeamMap) {
        const matchedTeam = collectionTeamMap.get(teamKey);
        if (!matchedTeam) {
          teamValid = false;
          errors.push({
            row: rowNum,
            column: "team_title",
            message: `Unknown team "${rawTeamTitle}" in linked collection`,
          });
        } else {
          resolvedTeamId = matchedTeam.id;
          resolvedTeamTitle = matchedTeam.team_title;
        }
      }

      if (!parsedRole) {
        errors.push({
          row: rowNum,
          column: "access_role",
          message: `Invalid access_role "${rawAccessRole}"; expected "write" or "read_only" (or "view_only"/"readonly")`,
        });
      }

      if (teamKey && parsedRole) {
        const group = teamGroups.get(teamKey) || {
          displayTitle: resolvedTeamTitle,
          firstRow: rowNum,
          writeCount: 0,
          readOnlyCount: 0,
          total: 0,
        };
        group.total += 1;
        if (parsedRole === "write") group.writeCount += 1;
        else group.readOnlyCount += 1;
        teamGroups.set(teamKey, group);
      }

      if (labCode && pcNumber !== null && !isDuplicatePc && teamValid && parsedRole) {
        assignments.push({
          lab_code: labCode,
          pc_number: pcNumber,
          mist_id: null,
          team_id: resolvedTeamId,
          team_title: resolvedTeamTitle,
          access_role: parsedRole,
        });
      }
    }
  }

  // 5. Team 3-PC (1 write + 2 read_only) enforcement
  if (params.mode === "team") {
    for (const group of teamGroups.values()) {
      if (group.total !== 3) {
        errors.push({
          row: group.firstRow,
          column: "team_title",
          message: `Team "${group.displayTitle}" has ${group.total} PC(s); every team must have 3 PCs (1 write, 2 read_only)`,
        });
      } else if (group.writeCount !== 1 || group.readOnlyCount !== 2) {
        errors.push({
          row: group.firstRow,
          column: "access_role",
          message: `Team "${group.displayTitle}" has ${group.writeCount} write PC(s) and ${group.readOnlyCount} read_only PC(s); every team must have exactly 1 write PC and 2 read_only PCs`,
        });
      }
    }
  }

  const summary = emptySummary(configuredLabs);
  const teamSet = new Set<string>();

  for (const item of assignments) {
    summary.total_pcs += 1;
    summary.by_lab[item.lab_code] = (summary.by_lab[item.lab_code] || 0) + 1;
    if (item.access_role === "write") summary.write_count += 1;
    else summary.read_only_count += 1;
    if (item.team_title) {
      const key = normalizeTeamTitleKey(item.team_title);
      if (key) teamSet.add(key);
    }
  }
  summary.teams_count = teamSet.size;

  const sortedAssignments = [...assignments].sort((a, b) => {
    if (a.lab_code !== b.lab_code) return a.lab_code === "MMG" ? -1 : 1;
    return a.pc_number - b.pc_number;
  });

  return {
    valid: errors.length === 0 && sortedAssignments.length > 0,
    summary,
    assignments: sortedAssignments,
    errors,
  };
}

export function parseAndValidateSeatPlanUpload(params: {
  bytes: Uint8Array;
  filename?: string;
  mimeType?: string;
  mode: ContestSeatMode;
  labs: readonly LabCode[];
  templates: readonly LabSeatTemplate[];
  collectionTeams?: readonly CollectionTeamLookup[] | null;
}): SeatPlanImportResult {
  const configuredLabs = normalizeLabCodes(params.labs);
  try {
    const rows = parseSeatPlanFile({
      bytes: params.bytes,
      filename: params.filename,
      mimeType: params.mimeType,
    });
    return validateSeatPlanRows({
      rows,
      mode: params.mode,
      labs: configuredLabs,
      templates: params.templates,
      collectionTeams: params.collectionTeams,
    });
  } catch (error) {
    const message =
      error instanceof SeatPlanParseError
        ? error.message
        : "Failed to parse uploaded seat plan file";
    return {
      valid: false,
      summary: emptySummary(configuredLabs),
      assignments: [],
      errors: [{ row: 1, message }],
    };
  }
}
