import { ContactForm } from "@/components/contacts/contact-form";
import { PageHeader } from "@/components/page-header";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { listCompanyNames } from "@/lib/data/contacts";
import { createContact } from "../actions";

export const metadata = { title: "New contact" };

export default async function NewContactPage() {
  const [me, people, companyNames] = await Promise.all([getCurrentProfile(), getProfiles(), listCompanyNames()]);
  return (
    <>
      <PageHeader title="New contact" back={{ href: "/contacts", label: "Contacts" }} />
      <ContactForm
        action={createContact}
        people={people}
        companyNames={companyNames}
        defaultOwnerId={me.id}
        cancelHref="/contacts"
      />
    </>
  );
}
