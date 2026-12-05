import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { StatusBadge } from "@/components/contacts/badges";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { createClient } from "@/lib/supabase/server";
import { type Company, type Contact, contactName } from "@/lib/types";
import { deleteCompany } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/companies/[id]">) {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("name").eq("id", (await params).id).maybeSingle();
  return { title: data?.name ?? "Company" };
}

export default async function CompanyPage({ params }: PageProps<"/companies/[id]">) {
  const id = requireId((await params).id);
  const supabase = await createClient();
  const [{ data: company }, { data: contacts }] = await Promise.all([
    supabase.from("companies").select("*").eq("id", id).maybeSingle<Company>(),
    supabase.from("contacts").select("id, first_name, last_name, role, email, status").eq("company_id", id).order("first_name"),
  ]);
  if (!company) notFound();
  const people = (contacts ?? []) as Pick<Contact, "id" | "first_name" | "last_name" | "role" | "email" | "status">[];
  const website = company.website && (/^https?:\/\//.test(company.website) ? company.website : `https://${company.website}`);

  return (
    <>
      <PageHeader
        back={{ href: "/companies", label: "Companies" }}
        title={company.name}
        actions={
          <>
            <ButtonLink href={`/companies/${id}/edit`} variant="outline">
              <PencilIcon /> Edit
            </ButtonLink>
            <ConfirmDeleteButton
              what={company.name}
              warning="Its contacts are kept, just no longer linked to a company."
              onDelete={deleteCompany.bind(null, id)}
            />
          </>
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Details</CardTitle>
          </CardHeader>
          <CardContent className="grid gap-2 text-sm">
            <p>
              <span className="text-muted-foreground">Website: </span>
              {website ? (
                <a href={website} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">
                  {company.website}
                </a>
              ) : "—"}
            </p>
            <p>
              <span className="text-muted-foreground">Phone: </span>
              {company.phone ? <a href={`tel:${company.phone}`}>{company.phone}</a> : "—"}
            </p>
            {company.notes && <p className="mt-2 whitespace-pre-wrap">{company.notes}</p>}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Contacts ({people.length})</CardTitle>
            <ButtonLink href="/contacts/new" variant="outline" size="sm">
              <PlusIcon /> Add
            </ButtonLink>
          </CardHeader>
          <CardContent>
            {people.length === 0 ? (
              <p className="text-sm text-muted-foreground">No contacts at this company yet.</p>
            ) : (
              <ul className="flex flex-col divide-y">
                {people.map((c) => (
                  <li key={c.id} className="flex items-center justify-between gap-2 py-2">
                    <Link href={`/contacts/${c.id}`} className="min-w-0 hover:underline">
                      <span className="font-medium">{contactName(c)}</span>
                      {c.role && <span className="text-sm text-muted-foreground"> · {c.role}</span>}
                    </Link>
                    <StatusBadge status={c.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
