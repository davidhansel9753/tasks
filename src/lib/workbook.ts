import ExcelJS from "exceljs";
import {
  PROPERTIES,
  SHEET_COLUMNS,
  STATUSES,
  TEAM,
  isPropertyArea,
  isTaskStatus,
  isTeamMember,
} from "./constants";
import { formatEtLabel, parseDueDate, parseLastUpdated } from "./time";
import type { TaskRecord } from "./types";

export type ImportedRow = Omit<TaskRecord, "id" | "createdAt">;

function cellText(value: unknown): string {
  if (value == null) return "";
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "object" && value && "text" in value) {
    return String((value as { text: unknown }).text ?? "").trim();
  }
  if (typeof value === "object" && value && "result" in value) {
    return cellText((value as { result: unknown }).result);
  }
  return String(value).trim();
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

function headerIndex(headers: string[]): Record<(typeof SHEET_COLUMNS)[number], number> {
  const map = new Map(headers.map((header, index) => [normalizeHeader(header), index]));
  const missing = SHEET_COLUMNS.filter((column) => !map.has(normalizeHeader(column)));
  if (missing.length) {
    throw new Error(`Missing columns: ${missing.join(", ")}. Expected ${SHEET_COLUMNS.join(", ")}.`);
  }
  return Object.fromEntries(
    SHEET_COLUMNS.map((column) => [column, map.get(normalizeHeader(column))!]),
  ) as Record<(typeof SHEET_COLUMNS)[number], number>;
}

function parseRow(
  values: unknown[],
  index: Record<(typeof SHEET_COLUMNS)[number], number>,
  archived: boolean,
  rowNumber: number,
): ImportedRow | null {
  const title = cellText(values[index.Task]);
  if (!title) return null;
  const assigneeRaw = cellText(values[index.Assignee]);
  const propertyRaw = cellText(values[index["Property / Area"]]);
  const statusRaw = cellText(values[index.Status]);
  if (assigneeRaw && !isTeamMember(assigneeRaw)) {
    throw new Error(`Row ${rowNumber}: Assignee "${assigneeRaw}" is not on the team list.`);
  }
  if (propertyRaw && !isPropertyArea(propertyRaw)) {
    throw new Error(`Row ${rowNumber}: Property / Area "${propertyRaw}" is not on the Lucern list.`);
  }
  const status = statusRaw ? statusRaw : archived ? "Closed" : "Open";
  if (!isTaskStatus(status)) {
    throw new Error(`Row ${rowNumber}: Status "${statusRaw}" must be Open, In Progress, or Closed.`);
  }
  const dueDate = parseDueDate(values[index["Due Date"]] ?? cellText(values[index["Due Date"]]));
  const notes = cellText(values[index.Notes]);
  const updatedBy = cellText(values[index["Updated By"]]);
  const last = parseLastUpdated(values[index["Last Updated"]] ?? cellText(values[index["Last Updated"]]));
  const done = archived || status === "Closed";
  return {
    title,
    assignee: assigneeRaw || null,
    propertyArea: propertyRaw || null,
    status: archived ? "Closed" : status,
    dueDate,
    notes,
    updatedBy,
    lastUpdated: last.iso,
    lastUpdatedLabel: last.label,
    done,
    archived,
  };
}

function parseTable(rows: unknown[][], archived: boolean): ImportedRow[] {
  if (rows.length === 0) throw new Error("The sheet is empty.");
  const headers = rows[0].map((value) => cellText(value));
  const index = headerIndex(headers);
  const imported: ImportedRow[] = [];
  for (let i = 1; i < rows.length; i += 1) {
    const parsed = parseRow(rows[i] ?? [], index, archived, i + 1);
    if (parsed) imported.push(parsed);
  }
  if (imported.length > 2000) throw new Error("Import is limited to 2,000 tasks.");
  return imported;
}

function parseCsv(text: string): unknown[][] {
  const rows: string[][] = [];
  let current = "";
  let row: string[] = [];
  let inQuotes = false;
  const input = text.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    if (inQuotes) {
      if (char === '"') {
        if (input[i + 1] === '"') {
          current += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(current);
      current = "";
    } else if (char === "\n") {
      row.push(current);
      rows.push(row);
      row = [];
      current = "";
    } else if (char !== "\r") {
      current += char;
    }
  }
  if (current.length || row.length) {
    row.push(current);
    rows.push(row);
  }
  return rows.filter((entry) => entry.some((cell) => cell.trim() !== ""));
}

export async function importWorkbook(
  buffer: Buffer,
  filename: string,
  csvTab: "Tasks" | "Closed" = "Tasks",
): Promise<{ running: ImportedRow[]; closed: ImportedRow[] }> {
  const lower = filename.toLowerCase();
  if (lower.endsWith(".csv")) {
    const table = parseCsv(buffer.toString("utf8"));
    const rows = parseTable(table, csvTab === "Closed");
    return csvTab === "Closed" ? { running: [], closed: rows } : { running: rows, closed: [] };
  }
  if (!lower.endsWith(".xlsx")) {
    throw new Error("Upload a .xlsx or .csv file that matches Frank's sheet.");
  }
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer as unknown as ArrayBuffer);
  const tasksSheet = workbook.getWorksheet("Tasks") ?? workbook.worksheets[0];
  const closedSheet = workbook.getWorksheet("Closed");
  if (!tasksSheet) throw new Error("The workbook needs a Tasks tab.");
  const toMatrix = (sheet: ExcelJS.Worksheet) => {
    const matrix: unknown[][] = [];
    sheet.eachRow({ includeEmpty: false }, (row) => {
      const values: unknown[] = [];
      for (let col = 1; col <= 8; col += 1) values.push(row.getCell(col).value);
      matrix.push(values);
    });
    return matrix;
  };
  const running = parseTable(toMatrix(tasksSheet), false);
  const closed = closedSheet ? parseTable(toMatrix(closedSheet), true) : [];
  return { running, closed };
}

function exportValues(task: TaskRecord): string[] {
  return [
    task.title,
    task.assignee ?? "",
    task.propertyArea ?? "",
    task.status,
    task.dueDate ?? "",
    task.notes ?? "",
    task.updatedBy ?? "",
    task.lastUpdatedLabel || (task.lastUpdated ? formatEtLabel(task.lastUpdated) : ""),
  ];
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function exportCsv(tasks: TaskRecord[]): string {
  const lines = [SHEET_COLUMNS.join(",")];
  for (const task of tasks) {
    lines.push(exportValues(task).map(csvEscape).join(","));
  }
  return `${lines.join("\n")}\n`;
}

async function styleSheet(sheet: ExcelJS.Worksheet, rows: TaskRecord[], closed: boolean) {
  sheet.columns = [
    { header: "Task", width: 35 },
    { header: "Assignee", width: 18 },
    { header: "Property / Area", width: 20 },
    { header: "Status", width: 14 },
    { header: "Due Date", width: 14 },
    { header: "Notes", width: 40 },
    { header: "Updated By", width: 16 },
    { header: "Last Updated", width: 20 },
  ];
  const header = sheet.getRow(1);
  header.font = { bold: true, color: { argb: "FFFFFFFF" }, name: "Arial", size: 10 };
  header.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F2937" } };
  header.alignment = { vertical: "middle" };
  header.height = 22;
  sheet.views = [{ state: "frozen", ySplit: 1 }];
  sheet.autoFilter = { from: "A1", to: "H1" };
  rows.forEach((task, index) => {
    const row = sheet.getRow(index + 2);
    exportValues(task).forEach((value, col) => {
      row.getCell(col + 1).value = value;
      row.getCell(col + 1).font = { name: "Arial", size: 10 };
    });
  });
  const last = Math.max(rows.length + 1, 999);
  if (!closed) {
    sheet.getColumn(2).eachCell({ includeEmpty: true }, () => undefined);
    for (let r = 2; r <= last; r += 1) {
      sheet.getCell(`B${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`"${TEAM.join(",")}"`],
      };
      sheet.getCell(`C${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`"${PROPERTIES.join(",")}"`],
      };
      sheet.getCell(`D${r}`).dataValidation = {
        type: "list",
        allowBlank: true,
        formulae: [`"${STATUSES.join(",")}"`],
      };
    }
  }
  sheet.addConditionalFormatting({
    ref: closed ? "D2:D1000" : "D2:D999",
    rules: [
      {
        type: "cellIs",
        operator: "equal",
        priority: 1,
        formulae: ['"Closed"'],
        style: {
          font: { color: { argb: "FF166534" } },
          fill: { type: "pattern", pattern: "solid", bgColor: { argb: "FFDCFCE7" } },
        },
      },
      ...(closed
        ? []
        : [
            {
              type: "cellIs" as const,
              operator: "equal" as const,
              priority: 2,
              formulae: ['"In Progress"'],
              style: {
                font: { color: { argb: "FF1E40AF" } },
                fill: { type: "pattern" as const, pattern: "solid" as const, bgColor: { argb: "FFDBEAFE" } },
              },
            },
            {
              type: "cellIs" as const,
              operator: "equal" as const,
              priority: 3,
              formulae: ['"Open"'],
              style: {
                font: { color: { argb: "FF991B1B" } },
                fill: { type: "pattern" as const, pattern: "solid" as const, bgColor: { argb: "FFFEE2E2" } },
              },
            },
          ]),
    ],
  });
}

export async function exportXlsx(running: TaskRecord[], closed: TaskRecord[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Lucern Tasks";
  const tasksSheet = workbook.addWorksheet("Tasks");
  const closedSheet = workbook.addWorksheet("Closed");
  await styleSheet(tasksSheet, running, false);
  await styleSheet(closedSheet, closed, true);
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export function sheetMatrix(tasks: TaskRecord[]): string[][] {
  return [[...SHEET_COLUMNS], ...tasks.map(exportValues)];
}

export function parseSheetMatrix(rows: unknown[][], archived: boolean): ImportedRow[] {
  if (!rows.length) return [];
  return parseTable(rows, archived);
}
