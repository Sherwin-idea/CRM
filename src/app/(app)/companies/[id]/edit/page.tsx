import { notFound } from "next/navigation";
import { CompanyForm } from "@/components/companies/company-form";
import { PageHeader } from "@/components/page-header";
import { createClient } from "@/lib/supabase/server";
import type { Company } from "@/lib/types";
import { updateCompany } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Edit company" };

export default async function EditCompanyPage({ params }: PageProps<"/companies/[id]/edit">) {
  const id = requireId((await params).id);
  const supabase = await createClient();
  const { data: company } = await supabase.from("companies").select("*").eq("id", id).maybeSingle<Company>();
  if (!company) notFound();
  return (
    <>
      <PageHeader title={`Edit ${company.name}`} back={{ href: `/companies/${id}`, label: "Back" }} />
      <CompanyForm action={updateCompany.bind(null, id)} company={company} cancelHref={`/companies/${id}`} />
    </>
  );
}
