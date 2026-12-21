import { bootstrap, withViewer } from "@/lib/api";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return withViewer(request, (identity, scope) => bootstrap(identity, scope));
}
