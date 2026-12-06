import { Suspense } from "react";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { StageBadge } from "@/components/deals/deal-bits";
import { TaskRow } from "@/components/tasks/task-bits";
import { listDeals } from "@/lib/data/deals";
import { listTasks } from "@/lib/data/tasks";
import { formatMoney } from "@/lib/money";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { StatusBadge, TagList } from "@/components/contacts/badges";
import { InteractionForm } from "@/components/interactions/interaction-form";
import { Timeline } from "@/components/interactions/timeline";
import { PageHeader } from "@/components/page-header";
import { PersonAvatar } from "@/components/person-avatar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { getProfiles } from "@/lib/auth";
import { getContact } from "@/lib/data/contacts";
import { listInteractions } from "@/lib/data/interactions";
import { customerHistory } from "@/lib/data/orders";
import { CustomerHistory } from "@/components/contacts/customer-history";
import { ContactEmails, ContactEmailsLoading } from "@/components/contacts/contact-emails";
import { formatDateTime, nowLocalInput } from "@/lib/dates";
import { CONTACT_TYPE_LABELS, contactName } from "@/lib/types";
import { deleteContact } from "../actions";
import { logInteraction } from "../../interactions/actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/contacts/[id]">) {
  const contact = await getContact((await params).id);
  return { title: contact ? contactName(contact) : "Contact" };
}

export default async function ContactPage({ params }: PageProps<"/contacts/[id]">) {
  const id = requireId((await params).id);
  const [contact, people, interactions, history, deals, tasks] = await Promise.all([
    getContact(id),
    getProfiles(),
    listInteractions({ contactId: id }),
    customerHistory(id),
    listDeals({ contactId: id }),
    listTasks({ contactId: id, includeDone: true }),
  ]);
  if (!contact) notFound();

  const byId = new Map(people.map((p) => [p.id, p]));
  const owner = contact.owner_id ? byId.get(contact.owner_id) : undefined;
  const creator = contact.created_by ? byId.get(contact.created_by) : undefined;

  return (
    <>
      <PageHeader
        back={{ href: "/contacts", label: "Contacts" }}
        title={contactName(contact)}
        description={
          [contact.role, contact.company?.name].filter(Boolean).join(" at ") || CONTACT_TYPE_LABELS[contact.type]
        }
        actions={
          <>
            <ButtonLink href={`/contacts/${id}/edit`} variant="outline">
              <PencilIcon /> Edit
            </ButtonLink>
            <ConfirmDeleteButton
              what={contactName(contact)}
              warning="Their logged interactions will be deleted too."
              onDelete={deleteContact.bind(null, id)}
            />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center gap-2">
                Details <StatusBadge status={contact.status} />
              </CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
                <Row label="Email">
                  {contact.email ? <a className="underline-offset-4 hover:underline" href={`mailto:${contact.email}`}>{contact.email}</a> : "—"}
                </Row>
                <Row label="Phone">
                  {contact.phone ? <a className="underline-offset-4 hover:underline" href={`tel:${contact.phone}`}>{contact.phone}</a> : "—"}
                </Row>
                <Row label="Company">
                  {contact.company ? (
                    <Link className="underline-offset-4 hover:underline" href={`/companies/${contact.company.id}`}>
                      {contact.company.name}
                    </Link>
                  ) : "—"}
                </Row>
                <Row label="Type">{CONTACT_TYPE_LABELS[contact.type]}</Row>
                <Row label="Source">{contact.source ?? "—"}</Row>
                <Row label="Owner">
                  {owner ? (
                    <span className="flex items-center gap-2">
                      <PersonAvatar name={owner.display_name} color={owner.color} className="size-5 text-[10px]" />
                      {owner.display_name}
                    </span>
                  ) : "—"}
                </Row>
                <Row label="Tags">{contact.tags.length ? <TagList tags={contact.tags} /> : "—"}</Row>
              </dl>
              {contact.notes && <p className="mt-4 text-sm whitespace-pre-wrap">{contact.notes}</p>}
              <p className="mt-4 text-xs text-muted-foreground">
                Added {formatDateTime(contact.created_at)}
                {creator ? ` by ${creator.display_name}` : ""}
              </p>
            </CardContent>
          </Card>

          <CustomerHistory contactId={id} history={history} />

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Deals</CardTitle>
              <ButtonLink href={`/deals/new?contact=${id}`} variant="outline" size="sm"><PlusIcon /> Add deal</ButtonLink>
            </CardHeader>
            <CardContent>
              {deals.length === 0 ? (
                <p className="text-sm text-muted-foreground">No deals with this contact.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {deals.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-2 py-2">
                      <Link href={`/deals/${d.id}`} className="min-w-0 truncate font-medium hover:underline">{d.name}</Link>
                      <span className="flex shrink-0 items-center gap-2">
                        <StageBadge stage={d.stage} />
                        <span className="w-20 text-right">{formatMoney(d.value_cents)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle>Tasks</CardTitle>
              <ButtonLink href={`/tasks/new?contact=${id}&return=/contacts/${id}`} variant="outline" size="sm"><PlusIcon /> Add task</ButtonLink>
            </CardHeader>
            <CardContent>
              {tasks.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tasks for this contact.</p>
              ) : (
                <ul className="flex flex-col divide-y">
                  {tasks.map((t) => <TaskRow key={t.id} task={t} assignee={t.assignee_id ? byId.get(t.assignee_id) : undefined} />)}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Suspense fallback={<ContactEmailsLoading />}>
            <ContactEmails contactId={id} email={contact.email} name={contactName(contact)} />
          </Suspense>
          <Card>
            <CardHeader>
              <CardTitle>Interactions</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-8">
              <InteractionForm action={logInteraction.bind(null, { contactId: id })} nowLocal={nowLocalInput()} />
              <Timeline items={interactions} people={people} on="contact" />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="min-w-0 break-words">{children}</dd>
    </>
  );
}
