import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon } from "lucide-react";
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
import { formatDateTime, nowLocalInput } from "@/lib/dates";
import { CONTACT_TYPE_LABELS, contactName } from "@/lib/types";
import { deleteContact } from "../actions";
import { logInteraction } from "./interaction-actions";

export async function generateMetadata({ params }: PageProps<"/contacts/[id]">) {
  const contact = await getContact((await params).id);
  return { title: contact ? contactName(contact) : "Contact" };
}

export default async function ContactPage({ params }: PageProps<"/contacts/[id]">) {
  const { id } = await params;
  const [contact, people, interactions] = await Promise.all([getContact(id), getProfiles(), listInteractions(id)]);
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

          <Card>
            <CardHeader>
              <CardTitle>Customer history</CardTitle>
            </CardHeader>
            <CardContent className="text-sm text-muted-foreground">
              Orders, lifetime spend and repeat-customer status appear here once Orders are built (Phase 2).
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Interactions</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-8">
            <InteractionForm action={logInteraction.bind(null, id)} nowLocal={nowLocalInput()} />
            <Timeline items={interactions} people={people} />
          </CardContent>
        </Card>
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
