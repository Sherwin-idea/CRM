import "server-only";
import { createClient } from "@/lib/supabase/server";
import type { Project, ProjectUpdate } from "@/lib/types";

export type ProjectSummary = Project & {
  tasksTotal: number;
  tasksDone: number;
  percent: number; // % of tasks done (0 when there are no tasks)
  spent: number; // expenses linked to the project
  earned: number; // income linked to the project
};

function summarize(
  p: Project,
  tasks: { project_id: string | null; status: string }[],
  entries: { project_id: string | null; kind: string; amount_cents: number }[],
): ProjectSummary {
  const mine = tasks.filter((t) => t.project_id === p.id);
  const done = mine.filter((t) => t.status === "done").length;
  const money = entries.filter((e) => e.project_id === p.id);
  return {
    ...p,
    tasksTotal: mine.length,
    tasksDone: done,
    percent: mine.length ? Math.round((done / mine.length) * 100) : 0,
    spent: money.filter((e) => e.kind === "expense").reduce((s, e) => s + e.amount_cents, 0),
    earned: money.filter((e) => e.kind === "income").reduce((s, e) => s + e.amount_cents, 0),
  };
}

export async function listProjects(query: { status?: string; q?: string } = {}): Promise<ProjectSummary[]> {
  const supabase = await createClient();
  let req = supabase.from("projects").select("*").order("due_date", { ascending: true, nullsFirst: false }).order("name").limit(500);
  if (query.status === "open") req = req.in("status", ["planning", "active", "on_hold"]);
  else if (query.status) req = req.eq("status", query.status);
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) req = req.or(`name.ilike.%${q}%,description.ilike.%${q}%`);
  const { data: projects, error } = await req;
  if (error) throw new Error(error.message);
  const ids = (projects ?? []).map((p) => p.id);
  if (!ids.length) return [];
  const [{ data: tasks }, { data: entries }] = await Promise.all([
    supabase.from("tasks").select("project_id, status").in("project_id", ids),
    supabase.from("ledger_entries").select("project_id, kind, amount_cents").in("project_id", ids),
  ]);
  return (projects as Project[]).map((p) => summarize(p, tasks ?? [], entries ?? []));
}

export async function getProject(id: string): Promise<ProjectSummary | null> {
  const supabase = await createClient();
  const { data: p } = await supabase.from("projects").select("*").eq("id", id).maybeSingle();
  if (!p) return null;
  const [{ data: tasks }, { data: entries }] = await Promise.all([
    supabase.from("tasks").select("project_id, status").eq("project_id", id),
    supabase.from("ledger_entries").select("project_id, kind, amount_cents").eq("project_id", id),
  ]);
  return summarize(p as Project, tasks ?? [], entries ?? []);
}

export async function listUpdates(projectId: string, limit = 100): Promise<ProjectUpdate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("project_updates")
    .select("*")
    .eq("project_id", projectId)
    .order("created_at", { ascending: false })
    .limit(limit);
  return data ?? [];
}
