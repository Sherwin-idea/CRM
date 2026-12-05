import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";

export const metadata = { title: "Companies" };

export default async function CompaniesPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("companies")
    .select("id, name, website, contacts(count)")
    .order("name");
  if (error) throw new Error(error.message);
  const companies = (data ?? []) as { id: string; name: string; website: string | null; contacts: { count: number }[] }[];

  return (
    <>
      <PageHeader
        title="Companies"
        description={`${companies.length} ${companies.length === 1 ? "company" : "companies"}`}
        actions={
          <ButtonLink href="/companies/new">
            <PlusIcon /> Add company
          </ButtonLink>
        }
      />
      {companies.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No companies yet. They&apos;re also created automatically when you type a new company on a contact.
        </div>
      ) : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {companies.map((c) => {
            const n = c.contacts[0]?.count ?? 0;
            return (
              <li key={c.id}>
                <Link href={`/companies/${c.id}`} className="flex items-center justify-between gap-3 p-3 hover:bg-muted/50">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{c.name}</p>
                    {c.website && <p className="truncate text-sm text-muted-foreground">{c.website}</p>}
                  </div>
                  <span className="shrink-0 text-sm text-muted-foreground">
                    {n} {n === 1 ? "contact" : "contacts"}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
