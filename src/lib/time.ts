import { TIMEZONE } from "./constants";

export function nowIso(): string {
  return new Date().toISOString();
}

export function todayEt(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export function addDaysEt(days: number): string {
  const [year, month, day] = todayEt().split("-").map(Number);
  const utc = Date.UTC(year, month - 1, day + days);
  return new Date(utc).toISOString().slice(0, 10);
}

export function formatEtLabel(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const get = (type: string) => parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")} ${get("hour")}:${get("minute")} ET`;
}

export function formatEtDisplay(value: Date | string | null | undefined, fallback = ""): string {
  if (!value) return fallback;
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return fallback;
  return new Intl.DateTimeFormat("en-US", {
    timeZone: TIMEZONE,
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(date) + " ET";
}

export function parseDueDate(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString().slice(0, 10);
  }
  const raw = String(value).trim();
  if (!raw) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: TIMEZONE,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(parsed);
  }
  return null;
}

export function parseLastUpdated(value: unknown): { iso: string | null; label: string | null } {
  if (value == null) return { iso: null, label: null };
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return { iso: value.toISOString(), label: formatEtLabel(value) };
  }
  const raw = String(value).trim();
  if (!raw) return { iso: null, label: null };
  const etMatch = raw.match(/^(\d{4}-\d{2}-\d{2})[ T](\d{1,2}):(\d{2})(?::\d{2})?\s*(ET)?$/i);
  if (etMatch) {
    const hour = etMatch[2].padStart(2, "0");
    const isoGuess = new Date(`${etMatch[1]}T${hour}:${etMatch[3]}:00-05:00`);
    if (!Number.isNaN(isoGuess.getTime())) {
      return { iso: isoGuess.toISOString(), label: `${etMatch[1]} ${hour}:${etMatch[3]} ET` };
    }
  }
  const parsed = new Date(raw);
  if (!Number.isNaN(parsed.getTime())) {
    return { iso: parsed.toISOString(), label: formatEtLabel(parsed) };
  }
  return { iso: null, label: raw };
}

export function dueState(dueDate: string | null, done: boolean): "none" | "overdue" | "soon" | "ok" {
  if (!dueDate || done) return dueDate ? "ok" : "none";
  const today = todayEt();
  if (dueDate < today) return "overdue";
  const soon = addDaysEt(3);
  if (dueDate <= soon) return "soon";
  return "ok";
}

export function formatDueDate(dueDate: string | null): string {
  if (!dueDate) return "—";
  const [year, month, day] = dueDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, day)));
}
