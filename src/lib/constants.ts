export const TEAM = ["Frank", "David", "Amber", "Anthony", "Karen"] as const;
export type TeamMember = (typeof TEAM)[number];

export const PROPERTIES = [
  "General",
  "Laurel Commerce",
  "Edmonston",
  "Kirby",
  "Innovation Park",
  "Ardena",
  "N Graham",
  "Marathea",
  "Kingspark",
  "Old Alexandria",
] as const;
export type PropertyArea = (typeof PROPERTIES)[number];

export const STATUSES = ["Open", "In Progress", "Closed"] as const;
export type TaskStatus = (typeof STATUSES)[number];

export const SHEET_COLUMNS = [
  "Task",
  "Assignee",
  "Property / Area",
  "Status",
  "Due Date",
  "Notes",
  "Updated By",
  "Last Updated",
] as const;

export const SPREADSHEET_ID =
  process.env.GOOGLE_SHEETS_SPREADSHEET_ID?.trim() ||
  "1dKk1-4uqbEDeXO_s3bR-R6lNTIRrEcgpWZeNnSIJnZU";

export const SPREADSHEET_URL = `https://docs.google.com/spreadsheets/d/${SPREADSHEET_ID}/edit`;

export const TIMEZONE = "America/New_York";

export function isTeamMember(value: string): value is TeamMember {
  return (TEAM as readonly string[]).includes(value);
}

export function isPropertyArea(value: string): value is PropertyArea {
  return (PROPERTIES as readonly string[]).includes(value);
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (STATUSES as readonly string[]).includes(value);
}
