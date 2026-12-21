import { autoPushIfConfigured, json, resolveUpdatedBy, withViewer } from "@/lib/api";
import { createTask } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (identity, scope) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const task = await createTask(scope, body, resolveUpdatedBy(identity, body.updatedBy));
    await autoPushIfConfigured(scope);
    return json({ task }, 201);
  });
}
