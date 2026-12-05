import { CompanyForm } from "@/components/companies/company-form";
import { PageHeader } from "@/components/page-header";
import { createCompany } from "../actions";

export const metadata = { title: "New company" };

export default function NewCompanyPage() {
  return (
    <>
      <PageHeader title="New company" back={{ href: "/companies", label: "Companies" }} />
      <CompanyForm action={createCompany} cancelHref="/companies" />
    </>
  );
}
