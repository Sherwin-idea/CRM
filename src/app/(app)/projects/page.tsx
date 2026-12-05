import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { DueBadge } from "@/components/due-badge";
import { PageHeader } from "@/components/page-header";
import { ProgressBar, ProjectStatusBadge } from "@/components/projects/project-bits";
import { UrlFilters } from "@/components/url-filters";
import { listProjects } from "@/lib/data/projects";
import { formatMoney } from "@/lib/money";
import { PROJECT_STATUSES, PROJECT_STATUS_LABELS } from "@/lib/types";

export const metadata = { title: "Projects" };

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const status = one("status") ?? "open";
  const projects = await listProjects({ status: status === "all" ? undefined : status, q: one("q") });

  return (
    <>
      <PageHeader
        title="Projects"
        description="Group tasks under a goal, track progress and spending, and print a one-page report."
        actions={<ButtonLink href="/projects/new"><PlusIcon /> Add project</ButtonLink>}
      />
      <UrlFilters
        placeholder="Search projects…"
        filters={[
          {
            key: "status",
            label: "Status",
            defaultValue: "open",
            options: [
              { value: "open", label: "Open projects" },
              ...PROJECT_STATUSES.map((s) => ({ value: s, label: PROJECT_STATUS_LABELS[s] })),
              { value: "all", label: "All projects" },
            ],
          },
        ]}
      />
      {projects.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No projects here yet. Start one for your next product launch or campaign.
        </div>
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2">
          {projects.map((p) => {
            const overBudget = p.budget_cents !== null && p.spent > p.budget_cents;
            const open = ["planning", "active", "on_hold"].includes(p.status);
            return (
              <li key={p.id}>
                <Link href={`/projects/${p.id}`} className="flex h-full flex-col gap-3 rounded-xl border p-4 transition-colors hover:bg-muted/40">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{p.name}</span>
                    <ProjectStatusBadge status={p.status} />
                  </div>
                  <div>
                    <div className="mb-1 flex justify-between text-xs text-muted-foreground">
                      <span>{p.tasksTotal ? `${p.tasksDone} of ${p.tasksTotal} tasks done` : "No tasks yet"}</span>
                      <span className="font-medium text-foreground">{p.percent}%</span>
                    </div>
                    <ProgressBar percent={p.percent} label={`${p.name} progress`} />
                  </div>
                  <div className="mt-auto flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {open && p.due_date && <DueBadge date={p.due_date} prefix="Due" />}
                    {p.budget_cents !== null ? (
                      <span className={overBudget ? "font-medium text-destructive" : undefined}>
                        Spent {formatMoney(p.spent)} of {formatMoney(p.budget_cents)}
                      </span>
                    ) : p.spent > 0 ? (
                      <span>Spent {formatMoney(p.spent)}</span>
                    ) : null}
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
