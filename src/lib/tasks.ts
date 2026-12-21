import { randomUUID } from "node:crypto";
import { sql } from "./db";
import {
  isPropertyArea,
  isTaskStatus,
  isTeamMember,
  type TaskStatus,
} from "./constants";
import { formatEtLabel, parseDueDate } from "./time";
import type { DataScope, TaskRecord } from "./types";

type TaskRow = {
  id: string;
  title: string;
  assignee: string | null;
  property_area: string | null;
  status: string;
  due_date: string | Date | null;
  notes: string;
  updated_by: string;
  last_updated: string | Date | null;
  last_updated_label: string | null;
  done: boolean;
  archived: boolean;
  created_at: string | Date;
};

function asDateOnly(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  return String(value).slice(0, 10);
}

function asIso(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function mapTask(row: TaskRow): TaskRecord {
  const status = isTaskStatus(row.status) ? row.status : "Open";
  return {
    id: row.id,
    title: row.title,
    assignee: row.assignee,
    propertyArea: row.property_area,
    status,
    dueDate: asDateOnly(row.due_date),
    notes: row.notes ?? "",
    updatedBy: row.updated_by ?? "",
    lastUpdated: asIso(row.last_updated),
    lastUpdatedLabel: row.last_updated_label,
    done: Boolean(row.done),
    archived: Boolean(row.archived),
    createdAt: asIso(row.created_at) ?? new Date().toISOString(),
  };
}

export async function listTasks(scope: DataScope): Promise<TaskRecord[]> {
  const rows = await sql<TaskRow>(
    `select id, title, assignee, property_area, status, due_date, notes, updated_by,
            last_updated, last_updated_label, done, archived, created_at
       from tasks
      where scope = $1
      order by archived asc, done asc, due_date asc nulls last, created_at desc`,
    [scope],
  );
  return rows.map(mapTask);
}

export async function getTask(scope: DataScope, id: string): Promise<TaskRecord | null> {
  const rows = await sql<TaskRow>(
    `select id, title, assignee, property_area, status, due_date, notes, updated_by,
            last_updated, last_updated_label, done, archived, created_at
       from tasks
      where scope = $1 and id = $2`,
    [scope, id],
  );
  return rows[0] ? mapTask(rows[0]) : null;
}

export type TaskInput = {
  title?: unknown;
  assignee?: unknown;
  propertyArea?: unknown;
  status?: unknown;
  dueDate?: unknown;
  notes?: unknown;
  done?: unknown;
};

function cleanTitle(value: unknown): string {
  const title = String(value ?? "").trim();
  if (!title) throw new Error("Task title is required.");
  if (title.length > 300) throw new Error("Task title is too long.");
  return title;
}

function cleanAssignee(value: unknown): string | null {
  if (value == null || String(value).trim() === "") return null;
  const assignee = String(value).trim();
  if (!isTeamMember(assignee)) throw new Error("Assignee must be Frank, David, Amber, Anthony, or Karen.");
  return assignee;
}

function cleanProperty(value: unknown): string | null {
  if (value == null || String(value).trim() === "") return null;
  const property = String(value).trim();
  if (!isPropertyArea(property)) throw new Error("Property / Area is not one of the Lucern list values.");
  return property;
}

function cleanStatus(value: unknown, fallback: TaskStatus = "Open"): TaskStatus {
  if (value == null || String(value).trim() === "") return fallback;
  const status = String(value).trim();
  if (!isTaskStatus(status)) throw new Error("Status must be Open, In Progress, or Closed.");
  return status;
}

function cleanNotes(value: unknown): string {
  const notes = String(value ?? "");
  if (notes.length > 4000) throw new Error("Notes are too long.");
  return notes;
}

export async function createTask(
  scope: DataScope,
  input: TaskInput,
  updatedBy: string,
): Promise<TaskRecord> {
  const title = cleanTitle(input.title);
  const assignee = cleanAssignee(input.assignee);
  const propertyArea = cleanProperty(input.propertyArea);
  const status = cleanStatus(input.status, "Open");
  const dueDate = parseDueDate(input.dueDate);
  const notes = cleanNotes(input.notes);
  const done = status === "Closed";
  const id = randomUUID();
  const now = new Date();
  await sql(
    `insert into tasks (
        id, scope, title, assignee, property_area, status, due_date, notes,
        updated_by, last_updated, last_updated_label, done, archived
      ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,false)`,
    [
      id,
      scope,
      title,
      assignee,
      propertyArea,
      status,
      dueDate,
      notes,
      updatedBy,
      now.toISOString(),
      formatEtLabel(now),
      done,
    ],
  );
  const created = await getTask(scope, id);
  if (!created) throw new Error("Could not create the task.");
  return created;
}

export async function updateTask(
  scope: DataScope,
  id: string,
  input: TaskInput,
  updatedBy: string,
): Promise<TaskRecord> {
  const current = await getTask(scope, id);
  if (!current) throw new Error("Task not found.");
  const title = input.title === undefined ? current.title : cleanTitle(input.title);
  const assignee = input.assignee === undefined ? current.assignee : cleanAssignee(input.assignee);
  const propertyArea =
    input.propertyArea === undefined ? current.propertyArea : cleanProperty(input.propertyArea);
  let status = input.status === undefined ? current.status : cleanStatus(input.status, current.status);
  const dueDate = input.dueDate === undefined ? current.dueDate : parseDueDate(input.dueDate);
  const notes = input.notes === undefined ? current.notes : cleanNotes(input.notes);
  let done = current.done;
  if (typeof input.done === "boolean") {
    done = input.done;
    status = done ? "Closed" : status === "Closed" ? "Open" : status;
  } else if (input.status !== undefined) {
    done = status === "Closed";
  }
  const now = new Date();
  await sql(
    `update tasks
        set title = $3,
            assignee = $4,
            property_area = $5,
            status = $6,
            due_date = $7,
            notes = $8,
            updated_by = $9,
            last_updated = $10,
            last_updated_label = $11,
            done = $12
      where scope = $1 and id = $2`,
    [
      scope,
      id,
      title,
      assignee,
      propertyArea,
      status,
      dueDate,
      notes,
      updatedBy,
      now.toISOString(),
      formatEtLabel(now),
      done,
    ],
  );
  const updated = await getTask(scope, id);
  if (!updated) throw new Error("Task not found.");
  return updated;
}

export async function toggleTask(
  scope: DataScope,
  id: string,
  updatedBy: string,
): Promise<TaskRecord> {
  const current = await getTask(scope, id);
  if (!current) throw new Error("Task not found.");
  if (current.archived) throw new Error("Restore the task before changing its done state.");
  return updateTask(scope, id, { done: !current.done }, updatedBy);
}

export async function archiveTask(
  scope: DataScope,
  id: string,
  updatedBy: string,
): Promise<TaskRecord> {
  const current = await getTask(scope, id);
  if (!current) throw new Error("Task not found.");
  const now = new Date();
  await sql(
    `update tasks
        set archived = true,
            done = true,
            status = 'Closed',
            updated_by = $3,
            last_updated = $4,
            last_updated_label = $5
      where scope = $1 and id = $2`,
    [scope, id, updatedBy, now.toISOString(), formatEtLabel(now)],
  );
  const updated = await getTask(scope, id);
  if (!updated) throw new Error("Task not found.");
  return updated;
}

export async function restoreTask(
  scope: DataScope,
  id: string,
  updatedBy: string,
): Promise<TaskRecord> {
  const current = await getTask(scope, id);
  if (!current) throw new Error("Task not found.");
  const now = new Date();
  await sql(
    `update tasks
        set archived = false,
            done = false,
            status = 'Open',
            updated_by = $3,
            last_updated = $4,
            last_updated_label = $5
      where scope = $1 and id = $2`,
    [scope, id, updatedBy, now.toISOString(), formatEtLabel(now)],
  );
  const updated = await getTask(scope, id);
  if (!updated) throw new Error("Task not found.");
  return updated;
}

export async function archiveDone(scope: DataScope, updatedBy: string): Promise<number> {
  const now = new Date();
  const rows = await sql<{ id: string }>(
    `update tasks
        set archived = true,
            done = true,
            status = 'Closed',
            updated_by = $2,
            last_updated = $3,
            last_updated_label = $4
      where scope = $1 and archived = false and done = true
      returning id`,
    [scope, updatedBy, now.toISOString(), formatEtLabel(now)],
  );
  return rows.length;
}

export async function replaceAllTasks(
  scope: DataScope,
  running: Array<Omit<TaskRecord, "id" | "createdAt">>,
  closed: Array<Omit<TaskRecord, "id" | "createdAt">>,
): Promise<void> {
  await sql("delete from tasks where scope = $1", [scope]);
  for (const task of [...running.map((row) => ({ ...row, archived: false })), ...closed.map((row) => ({ ...row, archived: true }))]) {
    await sql(
      `insert into tasks (
          id, scope, title, assignee, property_area, status, due_date, notes,
          updated_by, last_updated, last_updated_label, done, archived
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        randomUUID(),
        scope,
        task.title,
        task.assignee,
        task.propertyArea,
        task.status,
        task.dueDate,
        task.notes,
        task.updatedBy,
        task.lastUpdated,
        task.lastUpdatedLabel,
        task.done,
        task.archived,
      ],
    );
  }
}

export async function insertImportedTasks(
  scope: DataScope,
  rows: Array<Omit<TaskRecord, "id" | "createdAt">>,
): Promise<number> {
  let count = 0;
  for (const task of rows) {
    await sql(
      `insert into tasks (
          id, scope, title, assignee, property_area, status, due_date, notes,
          updated_by, last_updated, last_updated_label, done, archived
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        randomUUID(),
        scope,
        task.title,
        task.assignee,
        task.propertyArea,
        task.status,
        task.dueDate,
        task.notes,
        task.updatedBy,
        task.lastUpdated,
        task.lastUpdatedLabel,
        task.done,
        task.archived,
      ],
    );
    count += 1;
  }
  return count;
}
