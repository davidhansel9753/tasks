import { errorJson, json, withViewer } from "@/lib/api";
import { listTasks, replaceAllTasks } from "@/lib/tasks";
import { pullSheets, pushSheets } from "@/lib/sheets";
import { getSyncStatus, recordSync, sheetsConfigured } from "@/lib/sync-meta";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withViewer(request, async (_identity, scope) => json(await getSyncStatus(scope)));
}

export async function POST(request: Request) {
  return withViewer(request, async (_identity, scope) => {
    const body = (await request.json().catch(() => ({}))) as { action?: string };
    const action = body.action === "push" ? "push" : body.action === "pull" ? "pull" : null;
    if (!action) return errorJson("Choose pull or push.");
    if (!sheetsConfigured()) {
      return json({
        ok: false,
        sync: await getSyncStatus(scope),
        message:
          "Google Sheets is not connected. The app is running on built-in server storage. Add a GOOGLE_SERVICE_ACCOUNT_JSON secret and share the Lucern Team Tasks sheet with that service account to turn on live sync.",
      });
    }
    try {
      if (action === "pull") {
        const imported = await pullSheets();
        await replaceAllTasks(scope, imported.running, imported.closed);
      } else {
        const tasks = await listTasks(scope);
        await pushSheets(
          tasks.filter((task) => !task.archived),
          tasks.filter((task) => task.archived),
        );
      }
      await recordSync(scope, action, null);
      return json({ ok: true, sync: await getSyncStatus(scope), tasks: await listTasks(scope) });
    } catch (error) {
      const message = error instanceof Error ? error.message : "Google Sheets sync failed.";
      await recordSync(scope, action, message);
      return json({ ok: false, sync: await getSyncStatus(scope), message }, 502);
    }
  });
}
