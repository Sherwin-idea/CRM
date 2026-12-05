import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { CloseDate, StageBadge, StagePicker } from "@/components/deals/deal-bits";
import { InteractionForm } from "@/components/interactions/interaction-form";
import { Timeline } from "@/components/interactions/timeline";
import { PageHeader } from "@/components/page-header";
import { PersonAvatar } from "@/components/person-avatar";
import { TaskRow } from "@/components/tasks/task-bits";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfiles } from "@/lib/auth";
import { getDeal } from "@/lib/data/deals";
import { listInteractions } from "@/lib/data/interactions";
import { listTasks } from "@/lib/data/tasks";
import { formatDateTime, nowLocalInput } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { contactName } from "@/lib/types";
import { logInteraction } from "../../interactions/actions";
import { deleteDeal } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/deals/[id]">) {
  const d = await getDeal((await params).id);
  return { title: d?.name ?? "Deal" };
}

export default async function DealPage({ params }: PageProps<"/deals/[id]">) {
  const id = requireId((await params).id);
  const [deal, people, interactions, tasks] = await Promise.all([
    getDeal(id),
    getProfiles(),
    listInteractions({ dealId: id }),
    listTasks({ dealId: id, includeDone: true }),
  ]);
  if (!deal) notFound();
  const byId = new Map(people.map((p) => [p.id, p]));
  const owner = deal.owner_id ? byId.get(deal.owner_id) : undefined;
  const creator = deal.created_by ? byId.get(deal.created_by) : undefined;

  return (
    <>
      <PageHeader
        back={{ href: "/deals", label: "Deals" }}
        title={<span className="flex flex-wrap items-center gap-3">{deal.name} <StageBadge stage={deal.stage} /></span>}
        description={`${formatMoney(deal.value_cents)}${deal.contact ? ` · ${contactName(deal.contact)}` : ""}`}
        actions={
          <>
            <ButtonLink href={`/deals/${id}/edit`} variant="outline"><PencilIcon /> Edit</ButtonLink>
            <ConfirmDeleteButton what={deal.name} warning="Its logged interactions are deleted too; linked tasks are kept." onDelete={deleteDeal.bind(null, id)} />
          </>
        }
      />

      <Card className="mb-6">
        <CardHeader><CardTitle>Stage</CardTitle></CardHeader>
        <CardContent><StagePicker dealId={id} stage={deal.stage} /></CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader><CardTitle>Details</CardTitle></CardHeader>
            <CardContent className="grid gap-2 text-sm">
              <p><span className="text-muted-foreground">Value: </span><span className="font-semibold">{formatMoney(deal.value_cents)}</span></p>
              <p>
                <span className="text-muted-foreground">Contact: </span>
                {deal.contact ? (
                  <Link href={`/contacts/${deal.contact.id}`} className="hover:underline">
                    {contactName(deal.contact)}{deal.contact.company ? ` (${deal.contact.company.name})` : ""}
                  </Link>
                ) : "—"}
              </p>
              <p className="flex items-center gap-2">
                <span className="text-muted-foreground">Owner: </span>
                {owner ? <><PersonAvatar name={owner.display_name} color={owner.color} className="size-5 text-[10px]" />{owner.display_name}</> : "—"}
              </p>
              <div className="flex items-center gap-1"><span className="text-muted-foreground">Expected close: </span>{deal.expected_close ? <CloseDate deal={deal} /> : "—"}</div>
              {deal.closed_at && <p><span className="text-muted-foreground">Closed: </span>{formatDateTime(deal.closed_at)}</p>}
              {deal.notes && <p className="mt-2 whitespace-pre-wrap">{deal.notes}</p>}
              <p className="mt-2 text-xs text-muted-foreground">Added {formatDateTime(deal.created_at)}{creator ? ` by ${creator.display_name}` : ""}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              <ButtonLink href={`/tasks/new?deal=${id}${deal.contact_id ? `&contact=${deal.contact_id}` : ""}&return=/deals/${id}`} variant="outline" size="sm">
                <PlusIcon /> Add task
              </ButtonLink>
            </CardHeader>
            <CardContent>
              {tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tasks for this deal.</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {tasks.map((t) => <TaskRow key={t.id} task={t} assignee={t.assignee_id ? byId.get(t.assignee_id) : undefined} />)}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
        <Card>
          <CardHeader><CardTitle>Interactions</CardTitle></CardHeader>
          <CardContent className="flex flex-col gap-8">
            <InteractionForm action={logInteraction.bind(null, { dealId: id })} nowLocal={nowLocalInput()} />
            <Timeline items={interactions} people={people} on="deal" />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
