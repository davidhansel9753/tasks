"use client";

import { useEffect, useMemo, useState } from "react";
import { PROPERTIES, STATUSES, TEAM, type TeamMember } from "@/lib/constants";
import { addDaysEt, dueState, formatDueDate, formatEtDisplay } from "@/lib/time";
import type { BootstrapPayload, SyncStatus, TaskRecord, ViewerInfo } from "@/lib/types";

type View = "running" | "mine" | "archived" | "sync";
type SortKey = "dueDate" | "assignee" | "property" | "updated";

const VIEW_LABELS: Record<View, string> = {
  running: "Running List",
  mine: "My Tasks",
  archived: "Archived / Closed",
  sync: "Sync & Import/Export",
};

const VIEW_SUBTITLES: Record<View, string> = {
  running: "Check a to-do when it is done. Archive it when the team is ready to close it out.",
  mine: "To-dos assigned to the selected teammate.",
  archived: "Closed items live here. Restore one to put it back on the running list.",
  sync: "Import, export, and optional live Google Sheets sync for Frank’s starter sheet.",
};

function lastUpdatedText(task: TaskRecord): string {
  if (task.lastUpdated) return formatEtDisplay(task.lastUpdated);
  if (task.lastUpdatedLabel) return `${task.lastUpdatedLabel} (from sheet)`;
  return "—";
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      ...(init?.body instanceof FormData ? {} : { "content-type": "application/json" }),
      ...(init?.headers ?? {}),
    },
  });
  const data = (await response.json().catch(() => ({}))) as T & { error?: string; message?: string };
  if (!response.ok) throw new Error(data.error || data.message || "Request failed.");
  return data;
}

function statusClass(status: string) {
  if (status === "Closed") return "bg-emerald-100 text-emerald-800";
  if (status === "In Progress") return "bg-blue-100 text-blue-800";
  return "bg-red-100 text-red-800";
}

function dueClass(state: ReturnType<typeof dueState>) {
  if (state === "overdue") return "text-red-700 font-semibold";
  if (state === "soon") return "text-amber-700 font-semibold";
  return "text-slate-600";
}

export function LucernTasksApp() {
  const [payload, setPayload] = useState<BootstrapPayload | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<View>("running");
  const [person, setPerson] = useState<TeamMember>("Frank");
  const [updatedBy, setUpdatedBy] = useState<TeamMember>("Frank");
  const [assigneeFilter, setAssigneeFilter] = useState<string>("");
  const [propertyFilter, setPropertyFilter] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<string>("");
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("dueDate");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [quick, setQuick] = useState({
    title: "",
    assignee: "Frank" as string,
    propertyArea: "General",
    dueDate: addDaysEt(7),
    notes: "",
  });
  const [importMode, setImportMode] = useState<"merge" | "replace">("merge");
  const [csvTab, setCsvTab] = useState<"Tasks" | "Closed">("Tasks");
  const [importFile, setImportFile] = useState<File | null>(null);

  const tasks = payload?.tasks ?? [];
  const viewer = payload?.viewer;
  const sync = payload?.sync;
  const selected = tasks.find((task) => task.id === selectedId) ?? null;

  async function reload() {
    const data = await api<BootstrapPayload>("/api/bootstrap");
    setPayload(data);
    return data;
  }

  useEffect(() => {
    reload()
      .then((data) => {
        const mapped = data.viewer.mappedMember;
        if (mapped) {
          setPerson(mapped);
          setUpdatedBy(mapped);
          setQuick((current) => ({ ...current, assignee: mapped }));
        } else {
          setQuick((current) => ({ ...current, assignee: current.assignee || "Frank" }));
        }
        const storedPerson = window.localStorage.getItem("lucern-person") as TeamMember | null;
        const storedUpdater = window.localStorage.getItem("lucern-updated-by") as TeamMember | null;
        if (!mapped && storedPerson && TEAM.includes(storedPerson)) setPerson(storedPerson);
        if (!mapped && storedUpdater && TEAM.includes(storedUpdater)) setUpdatedBy(storedUpdater);
      })
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load tasks."));
  }, []);

  useEffect(() => {
    window.localStorage.setItem("lucern-person", person);
  }, [person]);

  useEffect(() => {
    window.localStorage.setItem("lucern-updated-by", updatedBy);
  }, [updatedBy]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 2800);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") setSelectedId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const running = tasks.filter((task) => !task.archived);
  const archived = tasks.filter((task) => task.archived);
  const kpiSource = view === "mine" ? running.filter((task) => task.assignee === person) : running;
  const kpis = {
    open: kpiSource.filter((task) => !task.done && task.status === "Open").length,
    inProgress: kpiSource.filter((task) => !task.done && task.status === "In Progress").length,
    overdue: kpiSource.filter((task) => dueState(task.dueDate, task.done) === "overdue").length,
    ready: kpiSource.filter((task) => task.done).length,
    archived: view === "mine" ? archived.filter((task) => task.assignee === person).length : archived.length,
  };

  const visible = useMemo(() => {
    let rows = view === "archived" ? archived : running;
    if (view === "mine") rows = rows.filter((task) => task.assignee === person);
    if (view !== "mine" && assigneeFilter) rows = rows.filter((task) => task.assignee === assigneeFilter);
    if (propertyFilter) rows = rows.filter((task) => task.propertyArea === propertyFilter);
    if (statusFilter) rows = rows.filter((task) => task.status === statusFilter);
    const query = search.trim().toLowerCase();
    if (query) {
      rows = rows.filter((task) =>
        [task.title, task.assignee, task.propertyArea, task.status, task.notes, task.updatedBy]
          .filter(Boolean)
          .some((value) => String(value).toLowerCase().includes(query)),
      );
    }
    return [...rows].sort((a, b) => {
      if (sortKey === "assignee") return (a.assignee ?? "").localeCompare(b.assignee ?? "");
      if (sortKey === "property") return (a.propertyArea ?? "").localeCompare(b.propertyArea ?? "");
      if (sortKey === "updated") return (b.lastUpdated ?? "").localeCompare(a.lastUpdated ?? "");
      if (!a.dueDate && !b.dueDate) return a.title.localeCompare(b.title);
      if (!a.dueDate) return 1;
      if (!b.dueDate) return -1;
      return a.dueDate.localeCompare(b.dueDate);
    });
  }, [archived, assigneeFilter, person, propertyFilter, running, search, sortKey, statusFilter, view]);

  async function mutate(path: string, body?: unknown) {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ task?: TaskRecord }>(path, {
        method: "POST",
        body: JSON.stringify({ ...(body as object), updatedBy }),
      });
      if (result.task) {
        setPayload((current) =>
          current
            ? {
                ...current,
                tasks: current.tasks.map((task) => (task.id === result.task!.id ? result.task! : task)),
              }
            : current,
        );
      }
      await reload();
      if (path.includes("/archive")) setToast("Task archived.");
      else if (path.includes("/restore")) setToast("Task restored to the running list.");
      else if (path.includes("/toggle")) setToast("Done state updated.");
      else if (path.includes("archive-done")) setToast("Completed to-dos archived.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the task.");
    } finally {
      setBusy(false);
    }
  }

  async function saveTask(id: string, patch: Record<string, unknown>) {
    setBusy(true);
    setError(null);
    try {
      await api(`/api/tasks/${id}`, { method: "PATCH", body: JSON.stringify({ ...patch, updatedBy }) });
      await reload();
      setToast("Changes saved.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save the task.");
    } finally {
      setBusy(false);
    }
  }

  async function addTask(event: React.FormEvent) {
    event.preventDefault();
    if (!quick.title.trim()) return;
    setBusy(true);
    setError(null);
    try {
      await api("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ ...quick, updatedBy }),
      });
      setQuick({
        title: "",
        assignee: view === "mine" ? person : updatedBy,
        propertyArea: "General",
        dueDate: addDaysEt(7),
        notes: "",
      });
      await reload();
      setToast("To-do added.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not add the task.");
    } finally {
      setBusy(false);
    }
  }

  async function download(url: string, filename: string) {
    const response = await fetch(url);
    if (!response.ok) throw new Error("Export failed.");
    const blob = await response.blob();
    const href = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = href;
    link.download = filename;
    link.click();
    URL.revokeObjectURL(href);
  }

  async function onImport(file: File | null) {
    if (!file) return;
    setBusy(true);
    setError(null);
    try {
      const form = new FormData();
      form.set("file", file);
      form.set("mode", importMode);
      form.set("csvTab", csvTab);
      const result = await api<{ imported: number }>("/api/import", { method: "POST", body: form });
      await reload();
      setImportFile(null);
      setToast(`Imported ${result.imported} task${result.imported === 1 ? "" : "s"}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed.");
    } finally {
      setBusy(false);
    }
  }

  async function runSync(action: "pull" | "push") {
    setBusy(true);
    setError(null);
    try {
      const result = await api<{ ok: boolean; message?: string; tasks?: TaskRecord[]; sync: SyncStatus }>(
        "/api/sync",
        { method: "POST", body: JSON.stringify({ action }) },
      );
      await reload();
      if (!result.ok) {
        if (!sync?.configured) setToast(result.message || "Google Sheets is not connected yet.");
        else setError(result.message || "Sync did not complete.");
      } else setToast(action === "pull" ? "Pulled the latest sheet." : "Pushed tasks to Google Sheets.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Sync failed.");
    } finally {
      setBusy(false);
    }
  }

  if (!payload && !error) {
    return (
      <div className="min-h-screen grid place-items-center text-slate-500">
        Loading Lucern Tasks…
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#f4f6f8] text-slate-900">
      <div className="flex min-h-screen">
        <aside className="hidden md:flex w-64 shrink-0 flex-col bg-[#1F2937] text-white">
          <div className="px-5 py-6 border-b border-white/10">
            <div className="text-xs uppercase tracking-[0.18em] text-slate-300">Lucern Capital Partners</div>
            <div className="mt-1 text-xl font-semibold">Lucern Tasks</div>
            <div className="mt-1 text-sm text-slate-300">Team to-dos</div>
          </div>
          <nav className="p-3 space-y-1">
            {(Object.keys(VIEW_LABELS) as View[]).map((key) => (
              <button
                key={key}
                onClick={() => {
                  setView(key);
                  setError(null);
                  setToast(null);
                }}
                className={`w-full text-left rounded-lg px-3 py-2.5 text-sm ${
                  view === key ? "bg-white text-[#1F2937] font-semibold" : "text-slate-200 hover:bg-white/10"
                }`}
              >
                {VIEW_LABELS[key]}
              </button>
            ))}
          </nav>
          <div className="mt-auto p-4 text-xs text-slate-400">
            Mapped to Frank’s Lucern Team Tasks sheet
          </div>
        </aside>

        <div className="flex-1 min-w-0">
          <header className="bg-white border-b border-slate-200 px-4 md:px-8 py-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight">{VIEW_LABELS[view]}</h1>
              <p className="text-sm text-slate-500">{VIEW_SUBTITLES[view]}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <ViewerBadge viewer={viewer} />
              <label className="text-sm text-slate-600 flex items-center gap-2">
                Updated by
                <select
                  value={updatedBy}
                  onChange={(event) => setUpdatedBy(event.target.value as TeamMember)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5"
                >
                  {TEAM.map((member) => (
                    <option key={member}>{member}</option>
                  ))}
                </select>
              </label>
            </div>
          </header>

          <div className="md:hidden bg-[#1F2937] text-white px-3 py-2 flex flex-wrap gap-2">
            {(Object.keys(VIEW_LABELS) as View[]).map((key) => (
              <button
                key={key}
                onClick={() => {
                  setView(key);
                  setError(null);
                  setToast(null);
                }}
                className={`whitespace-nowrap rounded-full px-3 py-1.5 text-sm ${
                  view === key ? "bg-white text-[#1F2937] font-semibold" : "bg-white/10"
                }`}
              >
                {VIEW_LABELS[key]}
              </button>
            ))}
          </div>

          <main className="px-4 md:px-8 py-6 space-y-5">
            {error && (
              <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</div>
            )}
            {toast && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{toast}</div>
            )}

            {view !== "sync" && (
              <>
                <div className="flex flex-wrap gap-2">
                  <Kpi label="Open" value={kpis.open} tone="red" />
                  <Kpi label="In Progress" value={kpis.inProgress} tone="blue" />
                  <Kpi label="Overdue" value={kpis.overdue} tone="amber" />
                  <Kpi label="Ready to Archive" value={kpis.ready} tone="green" />
                  <Kpi label="Archived" value={kpis.archived} tone="slate" />
                </div>

                {view !== "archived" && (
                  <form onSubmit={addTask} className="rounded-2xl bg-white border border-slate-200 p-4 shadow-sm">
                    <div className="text-sm font-semibold text-slate-700 mb-3">Quick add</div>
                    <div className="grid gap-3 md:grid-cols-12">
                      <input
                        value={quick.title}
                        onChange={(event) => setQuick({ ...quick, title: event.target.value })}
                        placeholder="What needs to get done?"
                        className="md:col-span-4 rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <select
                        value={quick.assignee}
                        onChange={(event) => setQuick({ ...quick, assignee: event.target.value })}
                        className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
                      >
                        {TEAM.map((member) => (
                          <option key={member}>{member}</option>
                        ))}
                      </select>
                      <select
                        value={quick.propertyArea}
                        onChange={(event) => setQuick({ ...quick, propertyArea: event.target.value })}
                        className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
                      >
                        {PROPERTIES.map((property) => (
                          <option key={property}>{property}</option>
                        ))}
                      </select>
                      <input
                        type="date"
                        value={quick.dueDate}
                        onChange={(event) => setQuick({ ...quick, dueDate: event.target.value })}
                        className="md:col-span-2 rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <button
                        type="submit"
                        disabled={busy || !quick.title.trim()}
                        className="md:col-span-2 rounded-lg bg-[#1F2937] text-white px-4 py-2 font-medium disabled:opacity-50"
                      >
                        Add to-do
                      </button>
                      <input
                        value={quick.notes}
                        onChange={(event) => setQuick({ ...quick, notes: event.target.value })}
                        placeholder="Notes (optional)"
                        className="md:col-span-12 rounded-lg border border-slate-300 px-3 py-2"
                      />
                    </div>
                  </form>
                )}

                <div className="rounded-2xl bg-white border border-slate-200 shadow-sm overflow-hidden">
                  <div className="p-4 border-b border-slate-200 flex flex-col gap-3">
                    <div className="flex flex-col lg:flex-row lg:items-center gap-3 justify-between">
                      <input
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                        placeholder="Search tasks, notes, people, properties…"
                        className="w-full lg:max-w-md rounded-lg border border-slate-300 px-3 py-2"
                      />
                      <div className="flex flex-wrap items-center gap-2">
                        {view === "mine" && (
                          <div className="flex flex-wrap gap-1">
                            {TEAM.map((member) => (
                              <button
                                key={member}
                                onClick={() => {
                                  setPerson(member);
                                  setQuick((current) => ({ ...current, assignee: member }));
                                }}
                                className={`rounded-full px-3 py-1 text-sm ${
                                  person === member ? "bg-[#1F2937] text-white" : "bg-slate-100 text-slate-700"
                                }`}
                              >
                                {member}
                              </button>
                            ))}
                          </div>
                        )}
                        {view !== "archived" && (
                          <button
                            onClick={() => mutate("/api/archive-done")}
                            disabled={busy || kpis.ready === 0}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium disabled:opacity-40"
                          >
                            Archive Done
                          </button>
                        )}
                        <select
                          value={sortKey}
                          onChange={(event) => setSortKey(event.target.value as SortKey)}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        >
                          <option value="dueDate">Sort by Due Date</option>
                          <option value="assignee">Sort by Assignee</option>
                          <option value="property">Sort by Property</option>
                          <option value="updated">Sort by Last Updated</option>
                        </select>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {view !== "mine" && (
                        <FilterPills label="Assignee" value={assigneeFilter} options={[...TEAM]} onChange={setAssigneeFilter} />
                      )}
                      <FilterPills label="Property" value={propertyFilter} options={[...PROPERTIES]} onChange={setPropertyFilter} />
                      <FilterPills label="Status" value={statusFilter} options={[...STATUSES]} onChange={setStatusFilter} />
                    </div>
                  </div>

                  {visible.length === 0 ? (
                    <div className="px-6 py-16 text-center text-slate-500">
                      {view === "archived" ? "No archived to-dos yet." : "No to-dos match this view."}
                    </div>
                  ) : (
                    <ul>
                      {visible.map((task) => (
                        <TaskRow
                          key={task.id}
                          task={task}
                          archivedView={view === "archived"}
                          busy={busy}
                          onOpen={() => setSelectedId(task.id)}
                          onToggle={() => mutate(`/api/tasks/${task.id}/toggle`)}
                          onArchive={() => mutate(`/api/tasks/${task.id}/archive`)}
                          onRestore={() => mutate(`/api/tasks/${task.id}/restore`)}
                        />
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}

            {view === "sync" && sync && (
              <SyncPanel
                sync={sync}
                busy={busy}
                importMode={importMode}
                csvTab={csvTab}
                onImportMode={setImportMode}
                onCsvTab={setCsvTab}
                importFile={importFile}
                onImportFile={setImportFile}
                onImport={onImport}
                onExport={download}
                onSync={runSync}
              />
            )}
          </main>
        </div>
      </div>

      {selected && (
        <DetailDrawer
          task={selected}
          busy={busy}
          onClose={() => setSelectedId(null)}
          onSave={(patch) => saveTask(selected.id, patch)}
          onArchive={() => mutate(`/api/tasks/${selected.id}/archive`).then(() => setSelectedId(null))}
          onRestore={() => mutate(`/api/tasks/${selected.id}/restore`).then(() => setSelectedId(null))}
        />
      )}
    </div>
  );
}

function ViewerBadge({ viewer }: { viewer?: ViewerInfo }) {
  if (!viewer) return null;
  return (
    <div className="rounded-full bg-slate-100 px-3 py-1.5 text-sm text-slate-700">
      {viewer.mappedMember ? `Signed in as ${viewer.mappedMember}` : viewer.name}
      {viewer.simulated ? " · local preview" : ""}
    </div>
  );
}

function Kpi({ label, value, tone }: { label: string; value: number; tone: "red" | "blue" | "amber" | "green" | "slate" }) {
  const tones = {
    red: "bg-red-50 text-red-800",
    blue: "bg-blue-50 text-blue-800",
    amber: "bg-amber-50 text-amber-800",
    green: "bg-emerald-50 text-emerald-800",
    slate: "bg-slate-100 text-slate-700",
  };
  return (
    <div className={`rounded-full px-3 py-1.5 text-sm font-medium ${tones[tone]}`}>
      {label} · {value}
    </div>
  );
}

function FilterPills({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: string[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1">
      <span className="text-xs uppercase tracking-wide text-slate-400 mr-1">{label}</span>
      <button
        onClick={() => onChange("")}
        className={`rounded-full px-2.5 py-1 text-xs ${value === "" ? "bg-[#1F2937] text-white" : "bg-slate-100"}`}
      >
        All
      </button>
      {options.map((option) => (
        <button
          key={option}
          onClick={() => onChange(value === option ? "" : option)}
          className={`rounded-full px-2.5 py-1 text-xs ${value === option ? "bg-[#1F2937] text-white" : "bg-slate-100"}`}
        >
          {option}
        </button>
      ))}
    </div>
  );
}

function TaskRow({
  task,
  archivedView,
  busy,
  onOpen,
  onToggle,
  onArchive,
  onRestore,
}: {
  task: TaskRecord;
  archivedView: boolean;
  busy: boolean;
  onOpen: () => void;
  onToggle: () => void;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const due = dueState(task.dueDate, task.done);
  return (
    <li className="border-t border-slate-100 first:border-t-0">
      <div className="flex items-start gap-3 px-4 py-3 hover:bg-slate-50">
        {!archivedView && (
          <input
            type="checkbox"
            checked={task.done}
            disabled={busy}
            onChange={onToggle}
            className="mt-1 h-4 w-4 accent-[#1F2937]"
            aria-label={`Mark ${task.title} ${task.done ? "not done" : "done"}`}
          />
        )}
        <button onClick={onOpen} className="flex-1 min-w-0 text-left">
          <div className={`font-medium ${task.done ? "line-through text-slate-400" : "text-slate-900"}`}>{task.title}</div>
          <div className="mt-1 flex flex-wrap gap-2 text-xs text-slate-500">
            <span>{task.assignee || "Unassigned"}</span>
            <span>·</span>
            <span>{task.propertyArea || "No property"}</span>
            {task.notes ? (
              <>
                <span>·</span>
                <span className="truncate max-w-xs">{task.notes}</span>
              </>
            ) : null}
          </div>
        </button>
        <div className="hidden sm:flex flex-col items-end gap-1">
          <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${statusClass(task.status)}`}>{task.status}</span>
          <span className={`text-xs ${dueClass(due)}`}>
            {formatDueDate(task.dueDate)}
            {due === "overdue" ? " · Overdue" : due === "soon" ? " · Due soon" : ""}
          </span>
        </div>
        <div className="flex flex-col gap-1">
          {archivedView ? (
            <button onClick={onRestore} disabled={busy} className="text-sm text-teal-800 font-medium">
              Restore
            </button>
          ) : task.done ? (
            <button onClick={onArchive} disabled={busy} className="text-sm text-slate-700 font-medium">
              Archive
            </button>
          ) : null}
        </div>
      </div>
    </li>
  );
}

function DetailDrawer({
  task,
  busy,
  onClose,
  onSave,
  onArchive,
  onRestore,
}: {
  task: TaskRecord;
  busy: boolean;
  onClose: () => void;
  onSave: (patch: Record<string, unknown>) => Promise<void>;
  onArchive: () => void;
  onRestore: () => void;
}) {
  const [draft, setDraft] = useState(task);
  useEffect(() => setDraft(task), [task]);

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-slate-900/30" onClick={onClose}>
      <aside
        className="h-full w-full max-w-md bg-white shadow-2xl p-6 overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-xs uppercase tracking-wide text-slate-400">To-do details</div>
            <h2 className="text-xl font-semibold mt-1">Edit task</h2>
          </div>
          <button onClick={onClose} className="text-slate-500">
            Close
          </button>
        </div>
        <div className="mt-5 space-y-4">
          <label className="block text-sm">
            Task
            <input
              value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Assignee
            <select
              value={draft.assignee ?? ""}
              onChange={(event) => setDraft({ ...draft, assignee: event.target.value || null })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">Unassigned</option>
              {TEAM.map((member) => (
                <option key={member}>{member}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Property / Area
            <select
              value={draft.propertyArea ?? ""}
              onChange={(event) => setDraft({ ...draft, propertyArea: event.target.value || null })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              <option value="">None</option>
              {PROPERTIES.map((property) => (
                <option key={property}>{property}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Status
            <select
              value={draft.status}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  status: event.target.value as TaskRecord["status"],
                  done: event.target.value === "Closed",
                })
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            >
              {STATUSES.map((status) => (
                <option key={status}>{status}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            Due Date
            <input
              type="date"
              value={draft.dueDate ?? ""}
              onChange={(event) => setDraft({ ...draft, dueDate: event.target.value || null })}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <label className="block text-sm">
            Notes
            <textarea
              value={draft.notes}
              onChange={(event) => setDraft({ ...draft, notes: event.target.value })}
              rows={5}
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
            />
          </label>
          <div className="rounded-xl bg-slate-50 p-3 text-sm text-slate-600">
            <div>Updated By: {task.updatedBy || "—"}</div>
            <div>Last Updated: {lastUpdatedText(task)}</div>
          </div>
          <div className="flex flex-wrap gap-2 pt-2">
            <button
              disabled={busy}
              onClick={() =>
                onSave({
                  title: draft.title,
                  assignee: draft.assignee,
                  propertyArea: draft.propertyArea,
                  status: draft.status,
                  dueDate: draft.dueDate,
                  notes: draft.notes,
                })
              }
              className="rounded-lg bg-[#1F2937] text-white px-4 py-2"
            >
              Save changes
            </button>
            {task.archived ? (
              <button onClick={onRestore} className="rounded-lg border border-slate-300 px-4 py-2">
                Restore
              </button>
            ) : (
              <button onClick={onArchive} className="rounded-lg border border-slate-300 px-4 py-2">
                Archive
              </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function SyncPanel({
  sync,
  busy,
  importMode,
  csvTab,
  importFile,
  onImportMode,
  onCsvTab,
  onImportFile,
  onImport,
  onExport,
  onSync,
}: {
  sync: SyncStatus;
  busy: boolean;
  importMode: "merge" | "replace";
  csvTab: "Tasks" | "Closed";
  importFile: File | null;
  onImportMode: (mode: "merge" | "replace") => void;
  onCsvTab: (tab: "Tasks" | "Closed") => void;
  onImportFile: (file: File | null) => void;
  onImport: (file: File | null) => void;
  onExport: (url: string, filename: string) => Promise<void>;
  onSync: (action: "pull" | "push") => void;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Google Sheets sync</h2>
          <span
            className={`rounded-full px-3 py-1 text-xs font-semibold ${
              sync.configured ? "bg-emerald-100 text-emerald-800" : "bg-amber-100 text-amber-800"
            }`}
          >
            {sync.configured ? "Google Sheets connected" : "Google Sheets not connected"}
          </span>
        </div>
        <p className="text-sm text-slate-600">
          Live two-way sync targets Frank’s spreadsheet{" "}
          <a className="underline" href={sync.spreadsheetUrl} target="_blank" rel="noreferrer">
            Lucern Team Tasks
          </a>
          , tabs <strong>Tasks</strong> and <strong>Closed</strong>. Missing credentials never block the app.
        </p>
        {!sync.configured && (
          <div className="rounded-xl bg-slate-50 p-4 text-sm text-slate-700 space-y-2">
            <p>To connect live Google Sheets sync:</p>
            <ol className="list-decimal pl-5 space-y-1">
              <li>Create a Google Cloud service account and download its JSON key.</li>
              <li>Share the Lucern Team Tasks sheet with the service account email as an editor.</li>
              <li>Add the JSON as the app secret <code>GOOGLE_SERVICE_ACCOUNT_JSON</code>.</li>
            </ol>
          </div>
        )}
        {sync.serviceAccountEmail && (
          <p className="text-sm text-slate-600">Service account: {sync.serviceAccountEmail}</p>
        )}
        {sync.lastError && <p className="text-sm text-red-700">Last sync error: {sync.lastError}</p>}
        <div className="text-sm text-slate-500">
          Last pull: {sync.lastPullAt ? formatEtDisplay(sync.lastPullAt) : "Never"} · Last push:{" "}
          {sync.lastPushAt ? formatEtDisplay(sync.lastPushAt) : "Never"}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            disabled={busy}
            onClick={() => onSync("pull")}
            className="rounded-lg bg-[#1F2937] text-white px-4 py-2 disabled:opacity-50"
          >
            Pull from Sheets
          </button>
          <button
            disabled={busy}
            onClick={() => onSync("push")}
            className="rounded-lg border border-slate-300 px-4 py-2 disabled:opacity-50"
          >
            Push to Sheets
          </button>
        </div>
      </section>

      <section className="rounded-2xl bg-white border border-slate-200 p-5 shadow-sm space-y-4">
        <h2 className="text-lg font-semibold">Import / Export</h2>
        <p className="text-sm text-slate-600">
          Files use the exact 8-column structure from the starter sheet: Task, Assignee, Property / Area, Status, Due Date,
          Notes, Updated By, Last Updated.
        </p>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onExport("/api/export?format=xlsx", "Lucern Team Tasks.xlsx")}
            className="rounded-lg bg-[#1F2937] text-white px-4 py-2"
          >
            Export .xlsx
          </button>
          <button
            onClick={() => onExport("/api/export?format=csv&tab=Tasks", "Lucern Team Tasks - Tasks.csv")}
            className="rounded-lg border border-slate-300 px-4 py-2"
          >
            Export Tasks .csv
          </button>
          <button
            onClick={() => onExport("/api/export?format=csv&tab=Closed", "Lucern Team Tasks - Closed.csv")}
            className="rounded-lg border border-slate-300 px-4 py-2"
          >
            Export Closed .csv
          </button>
        </div>
        <div className="space-y-2">
          <div className="flex flex-wrap gap-3 text-sm">
            <label className="flex items-center gap-2">
              <input type="radio" checked={importMode === "merge"} onChange={() => onImportMode("merge")} />
              Merge into current list
            </label>
            <label className="flex items-center gap-2">
              <input type="radio" checked={importMode === "replace"} onChange={() => onImportMode("replace")} />
              Replace current list
            </label>
          </div>
          <label className="block text-sm">
            CSV tab
            <select
              value={csvTab}
              onChange={(event) => onCsvTab(event.target.value as "Tasks" | "Closed")}
              className="mt-1 rounded-lg border border-slate-300 px-3 py-2"
            >
              <option>Tasks</option>
              <option>Closed</option>
            </select>
          </label>
          <input
            type="file"
            accept=".xlsx,.csv"
            disabled={busy}
            onChange={(event) => onImportFile(event.target.files?.[0] ?? null)}
            className="block w-full text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-slate-100 file:px-3 file:py-2"
          />
          <button
            disabled={busy || !importFile}
            onClick={() => onImport(importFile)}
            className="rounded-lg bg-[#1F2937] text-white px-4 py-2 disabled:opacity-40"
          >
            Import file
          </button>
        </div>
      </section>
    </div>
  );
}
