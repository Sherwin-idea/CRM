import "server-only";
import { dueStatus, type DueStatus } from "@/lib/dates";
import { createClient } from "@/lib/supabase/server";
import { TASK_PRIORITIES, TASK_STATUSES, type TaskWithLinks } from "@/lib/types";

const SELECT =
  "*, contact:contacts(id, first_name, last_name), deal:deals(id, name), product:products(id, name), project:projects(id, name)";

export type TaskQuery = {
  assignee?: string; // a profile id, "none", or blank for everyone
  status?: string;
  priority?: string;
  q?: string;
  includeDone?: boolean;
  contactId?: string;
  dealId?: string;
  productId?: string;
  projectId?: string;
};

export async function listTasks(query: TaskQuery = {}): Promise<TaskWithLinks[]> {
  const supabase = await createClient();
  let req = supabase.from("tasks").select(SELECT).limit(1000);
  if (query.assignee === "none") req = req.is("assignee_id", null);
  else if (query.assignee) req = req.eq("assignee_id", query.assignee);
  if (query.status && TASK_STATUSES.includes(query.status as never)) req = req.eq("status", query.status);
  else if (!query.includeDone) req = req.neq("status", "done");
  if (query.priority && TASK_PRIORITIES.includes(query.priority as never)) req = req.eq("priority", query.priority);
  if (query.contactId) req = req.eq("contact_id", query.contactId);
  if (query.dealId) req = req.eq("deal_id", query.dealId);
  if (query.productId) req = req.eq("product_id", query.productId);
  if (query.projectId) req = req.eq("project_id", query.projectId);
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) req = req.or(`title.ilike.%${q}%,description.ilike.%${q}%`);
  req = req.order("due_date", { ascending: true, nullsFirst: false }).order("position");
  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as TaskWithLinks[];
}

export async function getTask(id: string): Promise<TaskWithLinks | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select(SELECT).eq("id", id).maybeSingle();
  return (data as unknown as TaskWithLinks) ?? null;
}

export type TaskGroup = { key: DueStatus | "none" | "done"; label: string; tasks: TaskWithLinks[] };

/** Groups open tasks by when they're due: Overdue, Today, This week, Later, No due date — then Done. */
export function groupByDue(tasks: TaskWithLinks[]): TaskGroup[] {
  const groups: TaskGroup[] = [
    { key: "overdue", label: "Overdue", tasks: [] },
    { key: "today", label: "Due today", tasks: [] },
    { key: "week", label: "This week", tasks: [] },
    { key: "later", label: "Later", tasks: [] },
    { key: "none", label: "No due date", tasks: [] },
    { key: "done", label: "Done", tasks: [] },
  ];
  const byKey = new Map(groups.map((g) => [g.key, g]));
  const rank = { high: 0, medium: 1, low: 2 } as const;
  for (const t of tasks) {
    const key = t.status === "done" ? "done" : t.due_date ? dueStatus(t.due_date) : "none";
    byKey.get(key)!.tasks.push(t);
  }
  for (const g of groups) {
    if (g.key === "done") g.tasks.sort((a, b) => (b.completed_at ?? "").localeCompare(a.completed_at ?? ""));
    else g.tasks.sort((a, b) => (a.due_date ?? "").localeCompare(b.due_date ?? "") || rank[a.priority] - rank[b.priority]);
  }
  return groups.filter((g) => g.tasks.length > 0);
}

/** Options for the "linked to" pickers on task and event forms. */
export async function linkOptions() {
  const supabase = await createClient();
  const [{ data: contacts }, { data: deals }, { data: products }, { data: projects }] = await Promise.all([
    supabase.from("contacts").select("id, first_name, last_name").order("first_name").limit(2000),
    supabase.from("deals").select("id, name, stage").order("name").limit(1000),
    supabase.from("products").select("id, name, active").order("name").limit(1000),
    supabase.from("projects").select("id, name, status").order("name").limit(500),
  ]);
  return {
    contacts: (contacts ?? []).map((c) => ({ id: c.id, label: [c.first_name, c.last_name].filter(Boolean).join(" ") })),
    deals: (deals ?? []).map((d) => ({ id: d.id, label: d.name })),
    products: (products ?? []).map((p) => ({ id: p.id, label: p.active ? p.name : `${p.name} (inactive)` })),
    projects: (projects ?? []).map((p) => ({
      id: p.id,
      label: p.status === "completed" || p.status === "cancelled" ? `${p.name} (${p.status})` : p.name,
    })),
  };
}
export type LinkOptions = Awaited<ReturnType<typeof linkOptions>>;
