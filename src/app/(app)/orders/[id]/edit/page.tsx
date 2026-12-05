import { notFound } from "next/navigation";
import { OrderForm } from "@/components/orders/order-form";
import { PageHeader } from "@/components/page-header";
import { orderFormData } from "@/lib/data/order-form-data";
import { getOrder } from "@/lib/data/orders";
import { centsToInput } from "@/lib/money";
import { updateOrder } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Edit order" };

export default async function EditOrderPage({ params }: PageProps<"/orders/[id]/edit">) {
  const id = requireId((await params).id);
  const [order, data] = await Promise.all([getOrder(id), orderFormData()]);
  if (!order) notFound();
  const money = (c: number) => (c ? centsToInput(c) : "");

  return (
    <>
      <PageHeader title={`Edit order #${order.order_number}`} back={{ href: `/orders/${id}`, label: "Back" }} />
      <OrderForm
        action={updateOrder.bind(null, id)}
        isEdit
        initial={{
          contact_id: order.contact_id ?? "",
          channel_id: order.channel_id ?? "",
          order_date: order.order_date,
          status: order.status,
          discount: money(order.discount_cents),
          shipping: money(order.shipping_charged_cents),
          tax: money(order.tax_cents),
          fees: centsToInput(order.fees_cents),
          tracking_number: order.tracking_number ?? "",
          notes: order.notes ?? "",
          items: order.items.map((i) => ({
            id: i.id,
            product_id: i.product_id ?? "",
            description: i.description,
            quantity: String(i.quantity),
            unit_price: centsToInput(i.unit_price_cents),
            frozen_cost_cents: i.unit_cost_cents,
          })),
        }}
        {...data}
        cancelHref={`/orders/${id}`}
      />
    </>
  );
}
