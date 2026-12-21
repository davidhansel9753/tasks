import type { TaskStatus, TeamMember } from "./constants";

export type DataScope = "production" | "preview";

export type TaskRecord = {
  id: string;
  title: string;
  assignee: string | null;
  propertyArea: string | null;
  status: TaskStatus;
  dueDate: string | null;
  notes: string;
  updatedBy: string;
  lastUpdated: string | null;
  lastUpdatedLabel: string | null;
  done: boolean;
  archived: boolean;
  createdAt: string;
};

export type ViewerInfo = {
  name: string;
  email: string;
  mappedMember: TeamMember | null;
  simulated: boolean;
  kind: "person" | "key";
};

export type SyncStatus = {
  configured: boolean;
  spreadsheetId: string;
  spreadsheetUrl: string;
  lastPullAt: string | null;
  lastPushAt: string | null;
  lastError: string | null;
  lastDirection: string | null;
  serviceAccountEmail: string | null;
};

export type BootstrapPayload = {
  viewer: ViewerInfo;
  tasks: TaskRecord[];
  sync: SyncStatus;
};
