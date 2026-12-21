import { JWT } from "google-auth-library";
import { SPREADSHEET_ID } from "./constants";
import { parseSheetMatrix, sheetMatrix, type ImportedRow } from "./workbook";
import type { TaskRecord } from "./types";
import { sheetsConfigured } from "./sync-meta";

type ServiceAccount = {
  client_email: string;
  private_key: string;
};

function readCredentials(): ServiceAccount | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ServiceAccount>;
    if (!parsed.client_email || !parsed.private_key) return null;
    return { client_email: parsed.client_email, private_key: parsed.private_key };
  } catch {
    return null;
  }
}

async function accessToken(): Promise<string> {
  const creds = readCredentials();
  if (!creds) throw new Error("Google Sheets credentials are not configured.");
  const client = new JWT({
    email: creds.client_email,
    key: creds.private_key,
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  });
  const token = await client.getAccessToken();
  if (!token.token) throw new Error("Could not authorize the Google service account.");
  return token.token;
}

async function sheetsFetch(path: string, init?: RequestInit): Promise<unknown> {
  const token = await accessToken();
  const response = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${SPREADSHEET_ID}${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const body = (await response.json().catch(() => ({}))) as { error?: { message?: string } };
  if (!response.ok) {
    throw new Error(body.error?.message || `Google Sheets request failed (${response.status}).`);
  }
  return body;
}

export async function pullSheets(): Promise<{ running: ImportedRow[]; closed: ImportedRow[] }> {
  if (!sheetsConfigured()) throw new Error("Google Sheets credentials are not configured.");
  const data = (await sheetsFetch(
    `/values:batchGet?ranges=${encodeURIComponent("Tasks!A1:H2000")}&ranges=${encodeURIComponent("Closed!A1:H2000")}`,
  )) as { valueRanges?: Array<{ values?: unknown[][] }> };
  const running = parseSheetMatrix(data.valueRanges?.[0]?.values ?? [], false);
  const closed = parseSheetMatrix(data.valueRanges?.[1]?.values ?? [], true);
  return { running, closed };
}

export async function pushSheets(running: TaskRecord[], closed: TaskRecord[]): Promise<void> {
  if (!sheetsConfigured()) throw new Error("Google Sheets credentials are not configured.");
  await sheetsFetch(`/values/${encodeURIComponent("Tasks!A2:H2000")}:clear`, { method: "POST", body: "{}" });
  await sheetsFetch(`/values/${encodeURIComponent("Closed!A2:H2000")}:clear`, { method: "POST", body: "{}" });
  const runningValues = sheetMatrix(running);
  const closedValues = sheetMatrix(closed);
  await sheetsFetch(`/values/${encodeURIComponent("Tasks!A1:H1")}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [runningValues[0]] }),
  });
  await sheetsFetch(`/values/${encodeURIComponent("Closed!A1:H1")}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [closedValues[0]] }),
  });
  if (runningValues.length > 1) {
    await sheetsFetch(
      `/values/${encodeURIComponent(`Tasks!A2:H${runningValues.length}`)}?valueInputOption=RAW`,
      { method: "PUT", body: JSON.stringify({ values: runningValues.slice(1) }) },
    );
  }
  if (closedValues.length > 1) {
    await sheetsFetch(
      `/values/${encodeURIComponent(`Closed!A2:H${closedValues.length}`)}?valueInputOption=RAW`,
      { method: "PUT", body: JSON.stringify({ values: closedValues.slice(1) }) },
    );
  }
}

export async function maybeAutoPush(running: TaskRecord[], closed: TaskRecord[]): Promise<void> {
  if (!sheetsConfigured()) return;
  await pushSheets(running, closed);
}
