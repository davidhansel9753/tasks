import { autoPushIfConfigured, json, resolveUpdatedBy, withViewer } from "@/lib/api";
import { archiveDone } from "@/lib/tasks";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  return withViewer(request, async (identity, scope) => {
    const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
    const count = await archiveDone(scope, resolveUpdatedBy(identity, body.updatedBy));
    await autoPushIfConfigured(scope);
    return json({ count });
  });
}
