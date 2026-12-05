import { EntryForm } from "@/components/money/entry-form";
import { PageHeader } from "@/components/page-header";
import { getSettings, listLedgerCategories } from "@/lib/data/money";
import { linkOptions } from "@/lib/data/tasks";
import { todayISO } from "@/lib/dates";
import { createEntry } from "../../actions";

export const metadata = { title: "Add income or expense" };

// Can be opened pre-filled: /money/entries/new?project=…&kind=income&return=/projects/…
export default async function NewEntryPage({ searchParams }: PageProps<"/money/entries/new">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [categories, settings, links] = await Promise.all([listLedgerCategories(), getSettings(), linkOptions()]);
  const ret = one("return");
  const returnTo = ret && ret.startsWith("/") && !ret.startsWith("//") ? ret : "/money/entries";
  const project = one("project");
  return (
    <>
      <PageHeader title="Add income or expense" back={{ href: returnTo, label: "Back" }} />
      <EntryForm
        action={createEntry}
        isEdit={false}
        categories={categories}
        projects={links.projects}
        settings={settings}
        returnTo={returnTo}
        entry={{
          entry_date: todayISO(),
          kind: one("kind") === "income" ? "income" : "expense",
          project_id: project && links.projects.some((p) => p.id === project) ? project : null,
        }}
      />
    </>
  );
}
