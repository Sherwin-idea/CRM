import { notFound } from "next/navigation";
import { DealForm } from "@/components/deals/deal-form";
import { PageHeader } from "@/components/page-header";
import { getProfiles } from "@/lib/auth";
import { getDeal } from "@/lib/data/deals";
import { linkOptions } from "@/lib/data/tasks";
import { updateDeal } from "../../actions";

export const metadata = { title: "Edit deal" };

export default async function EditDealPage({ params }: PageProps<"/deals/[id]/edit">) {
  const { id } = await params;
  const [deal, people, links] = await Promise.all([getDeal(id), getProfiles(), linkOptions()]);
  if (!deal) notFound();
  return (
    <>
      <PageHeader title={`Edit ${deal.name}`} back={{ href: `/deals/${id}`, label: "Back" }} />
      <DealForm action={updateDeal.bind(null, id)} isEdit deal={deal} people={people} contacts={links.contacts} cancelHref={`/deals/${id}`} />
    </>
  );
}
