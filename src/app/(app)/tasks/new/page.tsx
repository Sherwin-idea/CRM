import { PageHeader } from "@/components/page-header";
import { TaskForm } from "@/components/tasks/task-form";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { linkOptions } from "@/lib/data/tasks";
import { createTask } from "../actions";

export const metadata = { title: "New task" };

// Can be opened pre-filled, e.g. /tasks/new?contact=…&deal=…&product=…&due=2026-12-24&return=/contacts/…
export default async function NewTaskPage({ searchParams }: PageProps<"/tasks/new">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [me, people, links] = await Promise.all([getCurrentProfile(), getProfiles(), linkOptions()]);
  const has = (list: { id: string }[], id?: string) => (id && list.some((o) => o.id === id) ? id : null);
  const due = one("due");
  const ret = one("return");
  const returnTo = ret && ret.startsWith("/") && !ret.startsWith("//") ? ret : "/tasks";

  return (
    <>
      <PageHeader title="New task" back={{ href: returnTo, label: "Back" }} />
      <TaskForm
        action={createTask}
        isEdit={false}
        people={people}
        links={links}
        returnTo={returnTo}
        task={{
          assignee_id: me.id,
          due_date: due && /^\d{4}-\d{2}-\d{2}$/.test(due) ? due : null,
          contact_id: has(links.contacts, one("contact")),
          deal_id: has(links.deals, one("deal")),
          product_id: has(links.products, one("product")),
          project_id: has(links.projects, one("project")),
        }}
      />
    </>
  );
}
