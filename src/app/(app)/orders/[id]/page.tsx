import Link from "next/link";
import { notFound } from "next/navigation";
import { PencilIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { StatusChanger } from "@/components/orders/status-changer";
import { PageHeader } from "@/components/page-header";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getProfiles } from "@/lib/auth";
import { getOrder, ledgerForOrder, orderProfit } from "@/lib/data/orders";
import { formatDate, formatDateTime } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ACTIVE_ORDER_STATUSES, contactName } from "@/lib/types";
import { deleteOrder } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/orders/[id]">) {
  const o = await getOrder((await params).id);
  return { title: o ? `Order #${o.order_number}` : "Order" };
}

export default async function OrderPage({ params }: PageProps<"/orders/[id]">) {
  const id = requireId((await params).id);
  const [order, ledger, people] = await Promise.all([getOrder(id), ledgerForOrder(id), getProfiles()]);
  if (!order) notFound();

  const { revenue, cogs, profit } = orderProfit(order, order.items);
  const counts = ACTIVE_ORDER_STATUSES.includes(order.status);
  const creator = people.find((p) => p.id === order.created_by);
  const hasInhouse = order.items.some((i) => i.fulfillment === "inhouse");

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        title={
          <span className="flex flex-wrap items-center gap-3">
            Order #{order.order_number} <OrderStatusBadge status={order.status} />
          </span>
        }
        description={`${formatDate(order.order_date)}${order.channel ? ` · ${order.channel.name}` : ""}${order.external_ref ? ` · store order ${order.external_ref}` : ""}`}
        actions={
          <>
            <ButtonLink href={`/orders/${id}/edit`} variant="outline">
              <PencilIcon /> Edit
            </ButtonLink>
            <ConfirmDeleteButton
              what={`order #${order.order_number}`}
              warning="Its money entries are removed and any in-house stock is put back."
              onDelete={deleteOrder.bind(null, id)}
            />
          </>
        }
      />

      <Card className="mb-6">
        <CardHeader>
          <CardTitle>Update status</CardTitle>
          <CardDescription>
            {hasInhouse
              ? "In-house items leave stock when marked Shipped, and return if the order is cancelled or refunded."
              : "Print-on-demand only: stock isn't affected."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <StatusChanger orderId={id} status={order.status} />
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Items</CardTitle>
          </CardHeader>
          <CardContent className="px-0 sm:px-6">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead className="text-right">Qty</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="hidden text-right sm:table-cell">Cost each</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {order.items.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="whitespace-normal">
                      {i.product_id ? (
                        <Link href={`/products/${i.product_id}`} className="hover:underline">{i.description}</Link>
                      ) : (
                        i.description
                      )}
                      <Badge variant="outline" className="ml-2 font-normal">{i.fulfillment === "pod" ? "POD" : "In-house"}</Badge>
                    </TableCell>
                    <TableCell className="text-right">{i.quantity}</TableCell>
                    <TableCell className="text-right">{formatMoney(i.unit_price_cents)}</TableCell>
                    <TableCell className="hidden text-right text-muted-foreground sm:table-cell">{formatMoney(i.unit_cost_cents)}</TableCell>
                    <TableCell className="text-right">{formatMoney(i.quantity * i.unit_price_cents)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            <p className="mt-2 px-4 text-xs text-muted-foreground sm:px-0">
              “Cost each” is locked in when the item was added, so later cost changes don&apos;t alter past profit.
            </p>
          </CardContent>
        </Card>

        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Money</CardTitle>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-sm">
                <dt>Items</dt><dd className="text-right">{formatMoney(order.subtotal_cents)}</dd>
                <dt className="text-muted-foreground">− Discount</dt><dd className="text-right text-muted-foreground">{formatMoney(order.discount_cents)}</dd>
                <dt className="text-muted-foreground">+ Shipping charged</dt><dd className="text-right text-muted-foreground">{formatMoney(order.shipping_charged_cents)}</dd>
                <dt className="text-muted-foreground">+ Tax collected</dt><dd className="text-right text-muted-foreground">{formatMoney(order.tax_cents)}</dd>
                <dt className="border-t pt-1 font-medium">Customer paid</dt><dd className="border-t pt-1 text-right font-semibold">{formatMoney(order.total_cents)}</dd>
                <dt className="mt-3 text-muted-foreground">Revenue (excl. tax)</dt><dd className="mt-3 text-right">{formatMoney(revenue)}</dd>
                <dt className="text-muted-foreground">− Cost of goods</dt><dd className="text-right text-muted-foreground">{formatMoney(cogs)}</dd>
                <dt className="text-muted-foreground">− Fees</dt><dd className="text-right text-muted-foreground">{formatMoney(order.fees_cents)}</dd>
                <dt className="border-t pt-1 font-medium">Profit</dt>
                <dd className={cn("border-t pt-1 text-right font-semibold", counts && profit < 0 && "text-destructive")}>
                  {counts ? formatMoney(profit) : "—"}
                </dd>
              </dl>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Customer & shipping</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-1 text-sm">
              <p>
                {order.contact ? (
                  <Link href={`/contacts/${order.contact.id}`} className="font-medium hover:underline">{contactName(order.contact)}</Link>
                ) : (
                  <span className="text-muted-foreground">No customer</span>
                )}
                {order.contact?.email && <span className="text-muted-foreground"> · {order.contact.email}</span>}
              </p>
              <p><span className="text-muted-foreground">Tracking: </span>{order.tracking_number ?? "—"}</p>
              {order.notes && <p className="mt-2 whitespace-pre-wrap">{order.notes}</p>}
              <p className="mt-2 text-xs text-muted-foreground">
                Created {formatDateTime(order.created_at)}{creator ? ` by ${creator.display_name}` : ""}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Recorded in the books</CardTitle>
              <CardDescription>Created automatically from this order. They update whenever the order changes.</CardDescription>
            </CardHeader>
            <CardContent>
              {ledger.length === 0 ? (
                <p className="text-sm text-muted-foreground">Nothing: cancelled orders don&apos;t count.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {ledger.map((e) => (
                    <li key={e.id} className="flex justify-between gap-3 py-1.5">
                      <span>
                        {e.category?.name}
                        {e.gst_cents > 0 && <span className="text-muted-foreground"> · plus {formatMoney(e.gst_cents)} tax collected, tracked separately</span>}
                      </span>
                      <span className={cn("font-medium", e.kind === "income" ? "text-emerald-600 dark:text-emerald-400" : "text-foreground")}>
                        {e.kind === "income" ? "+" : "−"}{formatMoney(e.amount_cents)}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
