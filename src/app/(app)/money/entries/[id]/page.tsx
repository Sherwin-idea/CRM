import Link from "next/link";
import { notFound } from "next/navigation";
import { LockIcon } from "lucide-react";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { EntryForm } from "@/components/money/entry-form";
import { ProjectLinkForm } from "@/components/money/project-link-form";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { getProfiles } from "@/lib/auth";
import { getEntry, getSettings, listLedgerCategories } from "@/lib/data/money";
import { linkOptions } from "@/lib/data/tasks";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { LEDGER_SOURCE_LABELS } from "@/lib/types";
import { deleteEntry, updateEntry } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Money entry" };

export default async function EntryPage({ params, searchParams }: PageProps<"/money/entries/[id]">) {
  const id = requireId((await params).id);
  const { return: ret } = await searchParams;
  const [entry, categories, settings, links, people] = await Promise.all([
    getEntry(id),
    listLedgerCategories(),
    getSettings(),
    linkOptions(),
    getProfiles(),
  ]);
  if (!entry) notFound();
  const returnTo = typeof ret === "string" && ret.startsWith("/") && !ret.startsWith("//") ? ret : "/money/entries";
  const who = people.find((p) => p.id === entry.created_by)?.display_name;
  const added = `Added ${formatDateTime(entry.created_at)}${who ? ` by ${who}` : ""} · ${LEDGER_SOURCE_LABELS[entry.source]}`;

  if (entry.source !== "manual") {
    return (
      <>
        <PageHeader title={entry.description || entry.category?.name || "Entry"} back={{ href: returnTo, label: "Back" }} description={added} />
        <Card className="max-w-xl">
          <CardContent className="grid gap-2 text-sm">
            <p className="flex items-center gap-2 text-muted-foreground">
              <LockIcon className="size-4" /> Created automatically. To change it, change the{" "}
              {entry.order ? <Link className="underline" href={`/orders/${entry.order.id}`}>order #{entry.order.order_number}</Link> : "restock"}.
            </p>
            <p><span className="text-muted-foreground">Date: </span>{formatDate(entry.entry_date)}</p>
            <p><span className="text-muted-foreground">Category: </span>{entry.category?.name}</p>
            <p><span className="text-muted-foreground">Amount: </span>{entry.kind === "income" ? "+" : "−"}{formatMoney(entry.amount_cents)}</p>
            {entry.gst_cents > 0 && <p><span className="text-muted-foreground">Tax collected: </span>{formatMoney(entry.gst_cents)}</p>}
            <div className="mt-3">
              <ProjectLinkForm action={updateEntry.bind(null, id)} projects={links.projects} projectId={entry.project_id} returnTo={returnTo} />
            </div>
          </CardContent>
        </Card>
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="Edit entry"
        back={{ href: returnTo, label: "Back" }}
        description={added}
        actions={<ConfirmDeleteButton what="this entry" onDelete={deleteEntry.bind(null, id)} />}
      />
      <EntryForm
        action={updateEntry.bind(null, id)}
        isEdit
        entry={entry}
        categories={categories}
        projects={links.projects}
        settings={settings}
        returnTo={returnTo}
      />
    </>
  );
}
