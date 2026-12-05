"use client";

import { Kanban } from "@/components/kanban";
import { TaskCard } from "@/components/tasks/task-bits";
import { moveTask } from "@/app/(app)/tasks/actions";
import { TASK_STATUSES, TASK_STATUS_LABELS, type Profile, type TaskWithLinks } from "@/lib/types";

export function TasksBoard({ tasks, people }: { tasks: TaskWithLinks[]; people: Profile[] }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const items = tasks.map((t) => ({ ...t, column: t.status }));
  return (
    <Kanban
      columns={TASK_STATUSES.map((s) => ({ id: s, title: TASK_STATUS_LABELS[s], tone: s === "done" ? "success" : "default" }))}
      items={items}
      columnSummary={(_, list) => `${list.length} ${list.length === 1 ? "task" : "tasks"}`}
      renderCard={(t) => <TaskCard task={t} assignee={t.assignee_id ? byId.get(t.assignee_id) : undefined} />}
      onMove={moveTask}
    />
  );
}
