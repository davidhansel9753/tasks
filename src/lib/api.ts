import { dataScope, errorJson, json, requireViewer, resolveUpdatedBy, viewerInfo } from "./auth";
import { listTasks } from "./tasks";
import { getSyncStatus, recordSync, sheetsConfigured } from "./sync-meta";
import { maybeAutoPush } from "./sheets";
import type { VerifiedIdentity } from "../../cursor/identity";
import type { DataScope } from "./types";

export async function withViewer(
  request: Request,
  handler: (identity: VerifiedIdentity, scope: DataScope) => Promise<Response>,
): Promise<Response> {
  const identity = await requireViewer(request);
  if (identity instanceof Response) return identity;
  try {
    return await handler(identity, dataScope(identity));
  } catch (error) {
    const message = error instanceof Error ? error.message : "Something went wrong.";
    const status = message === "Task not found." ? 404 : 400;
    return errorJson(message, status);
  }
}

export async function bootstrap(identity: VerifiedIdentity, scope: DataScope) {
  const [tasks, sync] = await Promise.all([listTasks(scope), getSyncStatus(scope)]);
  return json({ viewer: viewerInfo(identity), tasks, sync });
}

export async function autoPushIfConfigured(scope: DataScope): Promise<void> {
  if (!sheetsConfigured()) return;
  try {
    const tasks = await listTasks(scope);
    await maybeAutoPush(
      tasks.filter((task) => !task.archived),
      tasks.filter((task) => task.archived),
    );
    await recordSync(scope, "push", null);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Google Sheets push failed.";
    await recordSync(scope, "push", message);
  }
}

export { json, errorJson, resolveUpdatedBy };
