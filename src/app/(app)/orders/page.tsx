import Link from "next/link";
import { FileUpIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { PageHeader } from "@/components/page-header";
import { UrlFilters } from "@/components/url-filters";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listChannels } from "@/lib/data/catalog";
import { listOrders, orderProfit } from "@/lib/data/orders";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import { ACTIVE_ORDER_STATUSES, ORDER_STATUSES, ORDER_STATUS_LABELS, contactName } from "@/lib/types";

export const metadata = { title: "Orders" };

export default async function OrdersPage({ searchParams }: PageProps<"/orders">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [orders, channels] = await Promise.all([
    listOrders({ q: one("q"), status: one("status"), channel: one("channel") }),
    listChannels(),
  ]);
  const counted = orders.filter((o) => ACTIVE_ORDER_STATUSES.includes(o.status));
  const sales = counted.reduce((s, o) => s + o.total_cents - o.tax_cents, 0);
  const profit = counted.reduce((s, o) => s + orderProfit(o, o.items).profit, 0);

  return (
    <>
      <PageHeader
        title="Orders"
        description={`${orders.length} ${orders.length === 1 ? "order" : "orders"} · sales ${formatMoney(sales)} · profit ${formatMoney(profit)}`}
        actions={
          <>
            <ButtonLink href="/orders/import" variant="outline">
              <FileUpIcon /> Import
            </ButtonLink>
            <ButtonLink href="/orders/new">
              <PlusIcon /> New order
            </ButtonLink>
          </>
        }
      />
      <UrlFilters
        placeholder="Search order #, store order #, customer, tracking…"
        filters={[
          {
            key: "status",
            label: "Status",
            all: "All statuses",
            options: [{ value: "open", label: "Not shipped yet" }, ...ORDER_STATUSES.map((s) => ({ value: s, label: ORDER_STATUS_LABELS[s] }))],
          },
          { key: "channel", label: "Channel", all: "All channels", options: channels.map((c) => ({ value: c.id, label: c.name })) },
        ]}
      />

      {orders.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No orders here yet. Add one with “New order”, or bring in a CSV file from your store with “Import”.
        </div>
      ) : (
        <>
          <ul className="flex flex-col divide-y rounded-lg border md:hidden">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/orders/${o.id}`} className="flex items-center justify-between gap-3 p-3 active:bg-muted">
                  <div className="min-w-0">
                    <p className="font-medium">
                      #{o.order_number} <span className="font-normal text-muted-foreground">· {formatDate(o.order_date)}{o.external_ref ? ` · store #${o.external_ref}` : ""}</span>
                    </p>
                    <p className="truncate text-sm text-muted-foreground">{o.contact ? contactName(o.contact) : "No customer"}{o.channel ? ` · ${o.channel.name}` : ""}</p>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <span className="font-medium">{formatMoney(o.total_cents)}</span>
                    <OrderStatusBadge status={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Order</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Customer</TableHead>
                  <TableHead>Channel</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Total</TableHead>
                  <TableHead className="text-right">Profit</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orders.map((o) => {
                  const counts = ACTIVE_ORDER_STATUSES.includes(o.status);
                  const p = orderProfit(o, o.items).profit;
                  return (
                    <TableRow key={o.id} className="relative">
                      <TableCell className="font-medium">
                        <Link href={`/orders/${o.id}`} className="after:absolute after:inset-0 hover:underline">#{o.order_number}</Link>
                        {o.external_ref && <span className="block text-xs font-normal text-muted-foreground">Store #{o.external_ref}</span>}
                      </TableCell>
                      <TableCell>{formatDate(o.order_date)}</TableCell>
                      <TableCell>{o.contact ? contactName(o.contact) : <span className="text-muted-foreground">—</span>}</TableCell>
                      <TableCell>{o.channel?.name ?? "—"}</TableCell>
                      <TableCell><OrderStatusBadge status={o.status} /></TableCell>
                      <TableCell className="text-right">{formatMoney(o.total_cents)}</TableCell>
                      <TableCell className={cn("text-right", !counts && "text-muted-foreground", counts && p < 0 && "text-destructive")}>
                        {counts ? formatMoney(p) : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </>
  );
}
