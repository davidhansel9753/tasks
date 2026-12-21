import { autoPushIfConfigured, errorJson, json, withViewer } from "@/lib/api";
import { insertImportedTasks, replaceAllTasks } from "@/lib/tasks";
import { importWorkbook } from "@/lib/workbook";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (_identity, scope) => {
    const form = await request.formData();
    const file = form.get("file");
    const mode = String(form.get("mode") ?? "merge");
    const csvTab = String(form.get("csvTab") ?? "Tasks") === "Closed" ? "Closed" : "Tasks";
    if (!(file instanceof File)) return errorJson("Choose a .xlsx or .csv file to import.");
    if (file.size > 2_000_000) return errorJson("Import files must be 2 MB or smaller.");
    const buffer = Buffer.from(await file.arrayBuffer());
    const imported = await importWorkbook(buffer, file.name, csvTab);
    if (mode === "replace") {
      await replaceAllTasks(scope, imported.running, imported.closed);
    } else {
      await insertImportedTasks(scope, [...imported.running, ...imported.closed]);
    }
    await autoPushIfConfigured(scope);
    return json({
      imported: imported.running.length + imported.closed.length,
      running: imported.running.length,
      closed: imported.closed.length,
      mode,
    });
  });
}
