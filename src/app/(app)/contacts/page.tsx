import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { StatusBadge, TagList } from "@/components/contacts/badges";
import { ContactFilters } from "@/components/contacts/contact-filters";
import { PageHeader } from "@/components/page-header";
import { PersonAvatar } from "@/components/person-avatar";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getProfiles } from "@/lib/auth";
import { listContacts, listTags } from "@/lib/data/contacts";
import { CONTACT_TYPE_LABELS, contactName } from "@/lib/types";

export const metadata = { title: "Contacts" };

export default async function ContactsPage({ searchParams }: PageProps<"/contacts">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const query = { q: one("q"), type: one("type"), status: one("status"), owner: one("owner"), tag: one("tag"), sort: one("sort") };

  const [contacts, people, tags] = await Promise.all([listContacts(query), getProfiles(), listTags()]);
  const personById = new Map(people.map((p) => [p.id, p]));
  const filtered = Object.values(query).some((v) => v && v !== "name");

  return (
    <>
      <PageHeader
        title="Contacts"
        description={`${contacts.length} ${contacts.length === 1 ? "contact" : "contacts"}${filtered ? " match" : ""}`}
        actions={
          <ButtonLink href="/contacts/new">
            <PlusIcon /> Add contact
          </ButtonLink>
        }
      />
      <ContactFilters people={people} tags={tags} />

      {contacts.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          {filtered ? "No contacts match these filters." : "No contacts yet. Add your first one!"}
        </div>
      ) : (
        <>
          {/* Phones: cards */}
          <ul className="flex flex-col divide-y rounded-lg border md:hidden">
            {contacts.map((c) => {
              const owner = c.owner_id ? personById.get(c.owner_id) : undefined;
              return (
                <li key={c.id}>
                  <Link href={`/contacts/${c.id}`} className="flex items-start gap-3 p-3 active:bg-muted">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{contactName(c)}</span>
                        <StatusBadge status={c.status} />
                      </div>
                      <p className="truncate text-sm text-muted-foreground">
                        {[c.company?.name, c.email].filter(Boolean).join(" · ") || CONTACT_TYPE_LABELS[c.type]}
                      </p>
                    </div>
                    {owner && <PersonAvatar name={owner.display_name} color={owner.color} className="size-6 text-xs" />}
                  </Link>
                </li>
              );
            })}
          </ul>

          {/* Desktop: table */}
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Company</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Tags</TableHead>
                  <TableHead>Owner</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {contacts.map((c) => {
                  const owner = c.owner_id ? personById.get(c.owner_id) : undefined;
                  return (
                    <TableRow key={c.id} className="relative">
                      <TableCell className="font-medium">
                        <Link href={`/contacts/${c.id}`} className="after:absolute after:inset-0 hover:underline">
                          {contactName(c)}
                        </Link>
                      </TableCell>
                      <TableCell>{c.company?.name ?? "—"}</TableCell>
                      <TableCell className="max-w-48 truncate">{c.email ?? "—"}</TableCell>
                      <TableCell>{CONTACT_TYPE_LABELS[c.type]}</TableCell>
                      <TableCell><StatusBadge status={c.status} /></TableCell>
                      <TableCell><TagList tags={c.tags} /></TableCell>
                      <TableCell>
                        {owner ? (
                          <span className="flex items-center gap-2">
                            <PersonAvatar name={owner.display_name} color={owner.color} className="size-6 text-xs" />
                            {owner.display_name}
                          </span>
                        ) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </>
  );
}
