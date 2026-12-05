import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon, PrinterIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { DueBadge } from "@/components/due-badge";
import { PageHeader } from "@/components/page-header";
import { ProgressBar, ProjectStatusBadge } from "@/components/projects/project-bits";
import { UpdatesLog } from "@/components/projects/updates-log";
import { TaskRow } from "@/components/tasks/task-bits";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfiles } from "@/lib/auth";
import { listEntries } from "@/lib/data/money";
import { getProject, listUpdates } from "@/lib/data/projects";
import { listTasks } from "@/lib/data/tasks";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { deleteProject } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/projects/[id]">) {
  const p = await getProject((await params).id);
  return { title: p?.name ?? "Project" };
}

export default async function ProjectPage({ params }: PageProps<"/projects/[id]">) {
  const id = requireId((await params).id);
  const [project, people, tasks, updates, entries] = await Promise.all([
    getProject(id),
    getProfiles(),
    listTasks({ projectId: id, includeDone: true }),
    listUpdates(id),
    listEntries({ projectId: id }, 500),
  ]);
  if (!project) notFound();
  const byId = new Map(people.map((p) => [p.id, p]));
  const owner = project.owner_id ? byId.get(project.owner_id) : undefined;
  const open = ["planning", "active", "on_hold"].includes(project.status);
  const budget = project.budget_cents;
  const over = budget !== null && project.spent > budget;
  const openTasks = tasks.filter((t) => t.status !== "done");
  const doneTasks = tasks.filter((t) => t.status === "done");

  return (
    <>
      <PageHeader
        back={{ href: "/projects", label: "Projects" }}
        title={<span className="flex flex-wrap items-center gap-3">{project.name} <ProjectStatusBadge status={project.status} /></span>}
        description={
          [
            owner && `Owner: ${owner.display_name}`,
            project.start_date && `Started ${formatDate(project.start_date)}`,
            project.due_date && `Due ${formatDate(project.due_date)}`,
          ].filter(Boolean).join(" · ") || undefined
        }
        actions={
          <>
            <ButtonLink href={`/projects/${id}/report`} variant="outline" target="_blank"><PrinterIcon /> Progress report</ButtonLink>
            <ButtonLink href={`/projects/${id}/edit`} variant="outline"><PencilIcon /> Edit</ButtonLink>
            <ConfirmDeleteButton what={project.name} warning="Its tasks and money entries are kept, just no longer linked to a project. Its updates are deleted." onDelete={deleteProject.bind(null, id)} />
          </>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Progress</span>
            <span className="text-2xl font-semibold">{project.percent}%</span>
          </div>
          <ProgressBar percent={project.percent} label="Project progress" />
          <p className="mt-2 text-xs text-muted-foreground">{project.tasksTotal ? `${project.tasksDone} of ${project.tasksTotal} tasks done` : "Add tasks to track progress"}</p>
        </div>
        <div className="rounded-xl border p-4">
          <div className="mb-2 flex items-baseline justify-between">
            <span className="text-sm text-muted-foreground">Spent</span>
            <span className={cn("text-2xl font-semibold", over && "text-destructive")}>{formatMoney(project.spent)}</span>
          </div>
          {budget !== null ? (
            <>
              <ProgressBar percent={budget ? (project.spent / budget) * 100 : 100} label="Budget used" tone={over ? "danger" : "default"} />
              <p className={cn("mt-2 text-xs", over ? "font-medium text-destructive" : "text-muted-foreground")}>
                {over ? `${formatMoney(project.spent - budget)} over the ${formatMoney(budget)} budget` : `${formatMoney(budget - project.spent)} left of ${formatMoney(budget)}`}
              </p>
            </>
          ) : (
            <p className="text-xs text-muted-foreground">No budget set. Edit the project to add one.</p>
          )}
        </div>
        <div className="rounded-xl border p-4">
          <span className="text-sm text-muted-foreground">Timeline</span>
          <div className="mt-2 flex flex-col gap-1 text-sm">
            {open && project.due_date ? <DueBadge date={project.due_date} prefix="Due" /> : <span>{project.due_date ? `Due ${formatDate(project.due_date)}` : "No due date"}</span>}
            {project.earned > 0 && <span className="text-xs text-muted-foreground">Income linked: {formatMoney(project.earned)}</span>}
          </div>
        </div>
      </div>

      {project.description && <p className="mb-6 max-w-3xl text-sm whitespace-pre-wrap">{project.description}</p>}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              <ButtonLink href={`/tasks/new?project=${id}&return=/projects/${id}`} variant="outline" size="sm"><PlusIcon /> Add task</ButtonLink>
            </CardHeader>
            <CardContent>
              {tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tasks yet. Break the project into steps; progress is the share of tasks done.</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {[...openTasks, ...doneTasks].map((t) => <TaskRow key={t.id} task={t} assignee={t.assignee_id ? byId.get(t.assignee_id) : undefined} hideProject />)}
                </ul>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>Money</CardTitle>
                <CardDescription>Income and expenses linked to this project.</CardDescription>
              </div>
              <ButtonLink href={`/money/entries/new?project=${id}&return=/projects/${id}`} variant="outline" size="sm"><PlusIcon /> Add expense</ButtonLink>
            </CardHeader>
            <CardContent>
              {entries.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing linked yet. Add an expense here, or open any money entry and pick this project.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {entries.map((e) => (
                    <li key={e.id} className="flex items-center justify-between gap-3 py-2">
                      <Link href={`/money/entries/${e.id}?return=/projects/${id}`} className="min-w-0 hover:underline">
                        <span className="block truncate">{e.description || e.category?.name}</span>
                        <span className="text-xs text-muted-foreground">{formatDate(e.entry_date)} · {e.category?.name}</span>
                      </Link>
                      <span className={cn("shrink-0 font-medium tabular-nums", e.kind === "income" && "text-emerald-700 dark:text-emerald-400")}>
                        {e.kind === "income" ? "+" : "−"}{formatMoney(e.amount_cents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader>
            <CardTitle>Progress updates</CardTitle>
            <CardDescription>A running log of how it&apos;s going. The latest ones appear on the printed report.</CardDescription>
          </CardHeader>
          <CardContent>
            <UpdatesLog projectId={id} updates={updates} people={people} />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
