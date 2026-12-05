"use client";

import Link from "next/link";
import { useOptimistic, useTransition } from "react";
import { Building2Icon, FolderKanbanIcon, HandshakeIcon, PackageIcon, UserIcon } from "lucide-react";
import { toast } from "sonner";
import { DueBadge } from "@/components/due-badge";
import { PersonAvatar } from "@/components/person-avatar";
import { Badge } from "@/components/ui/badge";
import { toggleTaskDone } from "@/app/(app)/tasks/actions";
import { cn } from "@/lib/utils";
import { TASK_PRIORITY_LABELS, contactName, type Profile, type TaskPriority, type TaskWithLinks } from "@/lib/types";

const PRIORITY_STYLES: Record<TaskPriority, string> = {
  high: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
  medium: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  low: "bg-muted text-muted-foreground",
};

export function PriorityBadge({ priority }: { priority: TaskPriority }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent font-normal", PRIORITY_STYLES[priority])}>
      {TASK_PRIORITY_LABELS[priority]}
    </Badge>
  );
}

/** Little links to whatever the task is about. */
export function TaskLinks({ task, hideProject }: { task: TaskWithLinks; hideProject?: boolean }) {
  const chips = [
    !hideProject && task.project &&{ href: `/projects/${task.project.id}`, label: task.project.name, Icon: FolderKanbanIcon },
    task.contact &&{ href: `/contacts/${task.contact.id}`, label: contactName(task.contact), Icon: UserIcon },
    task.deal && { href: `/deals/${task.deal.id}`, label: task.deal.name, Icon: HandshakeIcon },
    task.product && { href: `/products/${task.product.id}`, label: task.product.name, Icon: PackageIcon },
  ].filter(Boolean) as { href: string; label: string; Icon: typeof Building2Icon }[];
  if (!chips.length) return null;
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {chips.map(({ href, label, Icon }) => (
        <Link key={href} href={href} className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline">
          <Icon className="size-3" /> {label}
        </Link>
      ))}
    </span>
  );
}

/** Round tick-box that marks a task done (or not) right away. */
export function TaskCheckbox({ task }: { task: Pick<TaskWithLinks, "id" | "status" | "title"> }) {
  const [, start] = useTransition();
  const [done, setDone] = useOptimistic(task.status === "done");
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={done}
      aria-label={done ? `Mark “${task.title}” not done` : `Mark “${task.title}” done`}
      onClick={() =>
        start(async () => {
          setDone(!done);
          const r = await toggleTaskDone(task.id, !done);
          if (r?.error) toast.error(r.error);
        })
      }
      className={cn(
        "mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 transition-colors",
        done ? "border-emerald-600 bg-emerald-600 text-white" : "border-muted-foreground/40 hover:border-emerald-600",
      )}
    >
      {done && (
        <svg viewBox="0 0 16 16" className="size-3" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden>
          <path d="M3.5 8.5l3 3 6-7" />
        </svg>
      )}
    </button>
  );
}

/** One task in a list. */
export function TaskRow({
  task,
  assignee,
  showAssignee = true,
  hideProject,
}: {
  task: TaskWithLinks;
  assignee?: Profile;
  showAssignee?: boolean;
  hideProject?: boolean; // on the project's own page
}) {
  const done = task.status === "done";
  return (
    <li className="flex items-start gap-3 py-2.5">
      <TaskCheckbox task={task} />
      <div className="min-w-0 flex-1">
        <Link href={`/tasks/${task.id}`} className={cn("font-medium hover:underline", done && "text-muted-foreground line-through")}>
          {task.title}
        </Link>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          {!done && task.due_date && <DueBadge date={task.due_date} />}
          {!done && task.priority !== "medium" && <PriorityBadge priority={task.priority} />}
          {task.status === "in_progress" && <Badge variant="outline" className="font-normal">In progress</Badge>}
          <TaskLinks task={task} hideProject={hideProject} />
        </div>
      </div>
      {showAssignee && assignee && (
        <PersonAvatar name={assignee.display_name} color={assignee.color} className="size-6 text-xs" />
      )}
    </li>
  );
}

/** One task on the Kanban board. */
export function TaskCard({ task, assignee }: { task: TaskWithLinks; assignee?: Profile }) {
  return (
    <div className="rounded-lg border bg-background p-3 text-sm shadow-xs">
      <div className="flex items-start gap-2">
        <Link href={`/tasks/${task.id}`} className="min-w-0 flex-1 font-medium hover:underline">
          {task.title}
        </Link>
        {assignee && <PersonAvatar name={assignee.display_name} color={assignee.color} className="size-5 text-[10px]" />}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {task.status !== "done" && task.due_date && <DueBadge date={task.due_date} />}
        <PriorityBadge priority={task.priority} />
      </div>
      <div className="mt-2">
        <TaskLinks task={task} />
      </div>
    </div>
  );
}
