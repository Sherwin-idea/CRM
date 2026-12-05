import { DealForm } from "@/components/deals/deal-form";
import { PageHeader } from "@/components/page-header";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { linkOptions } from "@/lib/data/tasks";
import { createDeal } from "../actions";

export const metadata = { title: "New deal" };

export default async function NewDealPage({ searchParams }: PageProps<"/deals/new">) {
  const { contact } = await searchParams;
  const [me, people, links] = await Promise.all([getCurrentProfile(), getProfiles(), linkOptions()]);
  const contactId = typeof contact === "string" && links.contacts.some((c) => c.id === contact) ? contact : null;
  return (
    <>
      <PageHeader title="New deal" back={{ href: "/deals", label: "Deals" }} />
      <DealForm
        action={createDeal}
        isEdit={false}
        deal={{ owner_id: me.id, contact_id: contactId }}
        people={people}
        contacts={links.contacts}
        cancelHref={contactId ? `/contacts/${contactId}` : "/deals"}
      />
    </>
  );
}
