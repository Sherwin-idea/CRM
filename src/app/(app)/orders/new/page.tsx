import { OrderForm } from "@/components/orders/order-form";
import { PageHeader } from "@/components/page-header";
import { orderFormData } from "@/lib/data/order-form-data";
import { todayISO } from "@/lib/dates";
import { createOrder } from "../actions";

export const metadata = { title: "New order" };

// Manual order entry: direct sales, markets, or anything before the store integration exists.
export default async function NewOrderPage({ searchParams }: PageProps<"/orders/new">) {
  const { contact } = await searchParams;
  const data = await orderFormData();
  const defaultChannel = data.channels.find((c) => c.is_default) ?? data.channels[0];
  const contactId = typeof contact === "string" && data.contacts.some((c) => c.id === contact) ? contact : "";

  return (
    <>
      <PageHeader title="New order" back={{ href: "/orders", label: "Orders" }} />
      <OrderForm
        action={createOrder}
        isEdit={false}
        initial={{
          contact_id: contactId,
          channel_id: defaultChannel?.id ?? "",
          order_date: todayISO(),
          status: "paid",
          discount: "",
          shipping: "",
          tax: "",
          fees: "",
          tracking_number: "",
          notes: "",
          items: [],
        }}
        {...data}
        cancelHref="/orders"
      />
    </>
  );
}
