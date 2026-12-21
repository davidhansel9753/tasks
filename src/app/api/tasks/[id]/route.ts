import { autoPushIfConfigured, json, resolveUpdatedBy, withViewer } from "@/lib/api";
import { updateTask } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  return withViewer(request, async (identity, scope) => {
    const { id } = await context.params;
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const task = await updateTask(scope, id, body, resolveUpdatedBy(identity, body.updatedBy));
    await autoPushIfConfigured(scope);
    return json({ task });
  });
}
