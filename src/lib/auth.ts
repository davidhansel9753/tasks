import { requireIdentity, type VerifiedIdentity } from "../../cursor/identity";
import { TEAM, isTeamMember, type TeamMember } from "./constants";
import type { DataScope, ViewerInfo } from "./types";

const EMAIL_MAP: Record<string, TeamMember> = {
  "frank.forte@lucerncapital.com": "Frank",
  "david.hansel@lucerncapital.com": "David",
};

export async function requireViewer(request: Request): Promise<VerifiedIdentity | Response> {
  return requireIdentity(request);
}

export function dataScope(identity: VerifiedIdentity): DataScope {
  return identity.stage === "preview" ? "preview" : "production";
}

export function mapViewerToMember(identity: VerifiedIdentity): TeamMember | null {
  if (identity.kind !== "person") return null;
  const email = identity.email.trim().toLowerCase();
  if (email && EMAIL_MAP[email]) return EMAIL_MAP[email];
  const first = identity.name.trim().split(/\s+/)[0] ?? "";
  const match = TEAM.find((member) => member.toLowerCase() === first.toLowerCase());
  return match ?? null;
}

export function viewerInfo(identity: VerifiedIdentity): ViewerInfo {
  return {
    name: identity.kind === "person" ? identity.name || identity.email || "Team member" : identity.name || "Service",
    email: identity.kind === "person" ? identity.email : "",
    mappedMember: mapViewerToMember(identity),
    simulated: identity.simulated,
    kind: identity.kind,
  };
}

export function resolveUpdatedBy(identity: VerifiedIdentity, requested: unknown): TeamMember {
  if (typeof requested === "string" && isTeamMember(requested)) return requested;
  return mapViewerToMember(identity) ?? "Frank";
}

export function json(data: unknown, status = 200): Response {
  return Response.json(data, {
    status,
    headers: { "cache-control": "private, no-store" },
  });
}

export function errorJson(message: string, status = 400): Response {
  return json({ error: message }, status);
}
