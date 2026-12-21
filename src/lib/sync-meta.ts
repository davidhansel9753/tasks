import { sql } from "./db";
import { SPREADSHEET_ID, SPREADSHEET_URL } from "./constants";
import type { DataScope, SyncStatus } from "./types";

type SyncRow = {
  last_pull_at: string | Date | null;
  last_push_at: string | Date | null;
  last_error: string | null;
  last_direction: string | null;
};

function asIso(value: string | Date | null): string | null {
  if (!value) return null;
  if (value instanceof Date) return value.toISOString();
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString();
}

export function sheetsConfigured(): boolean {
  return Boolean(process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim());
}

export function serviceAccountEmail(): string | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as { client_email?: string };
    return parsed.client_email?.trim() || null;
  } catch {
    return null;
  }
}

export async function getSyncStatus(scope: DataScope): Promise<SyncStatus> {
  const rows = await sql<SyncRow>(
    `select last_pull_at, last_push_at, last_error, last_direction
       from sync_meta where scope = $1`,
    [scope],
  );
  const row = rows[0];
  return {
    configured: sheetsConfigured(),
    spreadsheetId: SPREADSHEET_ID,
    spreadsheetUrl: SPREADSHEET_URL,
    lastPullAt: asIso(row?.last_pull_at ?? null),
    lastPushAt: asIso(row?.last_push_at ?? null),
    lastError: row?.last_error ?? null,
    lastDirection: row?.last_direction ?? null,
    serviceAccountEmail: serviceAccountEmail(),
  };
}

export async function recordSync(
  scope: DataScope,
  direction: "pull" | "push",
  error: string | null,
): Promise<void> {
  await sql(
    `insert into sync_meta (scope, last_pull_at, last_push_at, last_error, last_direction)
     values ($1, case when $2 = 'pull' and $3::text is null then now() else null end,
             case when $2 = 'push' and $3::text is null then now() else null end,
             $3, $2)
     on conflict (scope) do update set
       last_pull_at = case when $2 = 'pull' and $3::text is null then now() else sync_meta.last_pull_at end,
       last_push_at = case when $2 = 'push' and $3::text is null then now() else sync_meta.last_push_at end,
       last_error = $3,
       last_direction = $2`,
    [scope, direction, error],
  );
}
