import { notFound } from "next/navigation";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { PageHeader } from "@/components/page-header";
import { TaskForm } from "@/components/tasks/task-form";
import { getProfiles } from "@/lib/auth";
import { getTask, linkOptions } from "@/lib/data/tasks";
import { formatDateTime } from "@/lib/dates";
import { deleteTask, updateTask } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/tasks/[id]">) {
  const t = await getTask((await params).id);
  return { title: t?.title ?? "Task" };
}

// A task's page is its edit form.
export default async function TaskPage({ params, searchParams }: PageProps<"/tasks/[id]">) {
  const id = requireId((await params).id);
  const { return: ret } = await searchParams;
  const [task, people, links] = await Promise.all([getTask(id), getProfiles(), linkOptions()]);
  if (!task) notFound();
  const returnTo = typeof ret === "string" && ret.startsWith("/") && !ret.startsWith("//") ? ret : "/tasks";
  const creator = people.find((p) => p.id === task.created_by);

  return (
    <>
      <PageHeader
        title="Task"
        back={{ href: returnTo, label: "Back" }}
        description={
          `Added ${formatDateTime(task.created_at)}${creator ? ` by ${creator.display_name}` : ""}` +
          (task.completed_at ? ` · done ${formatDateTime(task.completed_at)}` : "")
        }
        actions={<ConfirmDeleteButton what="this task" onDelete={deleteTask.bind(null, id)} />}
      />
      <TaskForm action={updateTask.bind(null, id)} isEdit task={task} people={people} links={links} returnTo={returnTo} />
    </>
  );
}
