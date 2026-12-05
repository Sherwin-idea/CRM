import { notFound } from "next/navigation";
import { ContactForm } from "@/components/contacts/contact-form";
import { PageHeader } from "@/components/page-header";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { getContact, listCompanyNames } from "@/lib/data/contacts";
import { contactName } from "@/lib/types";
import { updateContact } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Edit contact" };

export default async function EditContactPage({ params }: PageProps<"/contacts/[id]/edit">) {
  const id = requireId((await params).id);
  const [me, people, companyNames, contact] = await Promise.all([
    getCurrentProfile(),
    getProfiles(),
    listCompanyNames(),
    getContact(id),
  ]);
  if (!contact) notFound();

  return (
    <>
      <PageHeader title={`Edit ${contactName(contact)}`} back={{ href: `/contacts/${id}`, label: "Back" }} />
      <ContactForm
        action={updateContact.bind(null, id)}
        contact={{ ...contact, company_name: contact.company?.name ?? null }}
        people={people}
        companyNames={companyNames}
        defaultOwnerId={me.id}
        cancelHref={`/contacts/${id}`}
      />
    </>
  );
}
