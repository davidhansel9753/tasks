import { errorJson, withViewer } from "@/lib/api";
import { listTasks } from "@/lib/tasks";
import { exportCsv, exportXlsx } from "@/lib/workbook";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withViewer(request, async (_identity, scope) => {
    const url = new URL(request.url);
    const format = url.searchParams.get("format") === "csv" ? "csv" : "xlsx";
    const tab = url.searchParams.get("tab") === "Closed" ? "Closed" : "Tasks";
    const tasks = await listTasks(scope);
    const running = tasks.filter((task) => !task.archived);
    const closed = tasks.filter((task) => task.archived);
    if (format === "csv") {
      const csv = exportCsv(tab === "Closed" ? closed : running);
      return new Response(csv, {
        headers: {
          "content-type": "text/csv; charset=utf-8",
          "content-disposition": `attachment; filename="Lucern Team Tasks - ${tab}.csv"`,
          "cache-control": "private, no-store",
        },
      });
    }
    const xlsx = await exportXlsx(running, closed);
    return new Response(new Uint8Array(xlsx), {
      headers: {
        "content-type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "content-disposition": 'attachment; filename="Lucern Team Tasks.xlsx"',
        "cache-control": "private, no-store",
      },
    });
  });
}

export async function POST() {
  return errorJson("Use GET to export.", 405);
}
