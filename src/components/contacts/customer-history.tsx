import Link from "next/link";
import { PlusIcon, RepeatIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { OrderStatusBadge } from "@/components/orders/order-status-badge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { customerHistory } from "@/lib/data/orders";
import { formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";

type History = Awaited<ReturnType<typeof customerHistory>>;

export function CustomerHistory({ contactId, history }: { contactId: string; history: History }) {
  const { stats, orders } = history;
  const repeat = (stats?.order_count ?? 0) >= 2;

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2">
        <CardTitle className="flex items-center gap-2">
          Customer history
          {repeat && (
            <Badge className="border-transparent bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200">
              <RepeatIcon /> Repeat customer
            </Badge>
          )}
        </CardTitle>
        <ButtonLink href={`/orders/new?contact=${contactId}`} variant="outline" size="sm">
          <PlusIcon /> New order
        </ButtonLink>
      </CardHeader>
      <CardContent>
        {orders.length === 0 ? (
          <p className="text-sm text-muted-foreground">No orders yet.</p>
        ) : (
          <>
            <dl className="mb-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Lifetime spend" value={formatMoney(stats?.lifetime_spend_cents ?? 0)} />
              <Stat label="Orders" value={String(stats?.order_count ?? 0)} />
              <Stat label="Average order" value={formatMoney(stats?.average_order_cents ?? 0)} />
              <Stat label="Last order" value={stats?.last_order_date ? formatDate(stats.last_order_date) : "—"} />
            </dl>
            <ul className="flex flex-col divide-y text-sm">
              {orders.map((o) => (
                <li key={o.id} className="flex items-center justify-between gap-2 py-2">
                  <Link href={`/orders/${o.id}`} className="hover:underline">
                    <span className="font-medium">#{o.order_number}</span>{" "}
                    <span className="text-muted-foreground">· {formatDate(o.order_date)}</span>
                  </Link>
                  <span className="flex items-center gap-2">
                    <OrderStatusBadge status={o.status} />
                    <span className="w-20 text-right font-medium">{formatMoney(o.total_cents)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <p className="mt-3 text-xs text-muted-foreground">Totals exclude tax and don&apos;t count cancelled or refunded orders.</p>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-muted/50 p-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className="font-semibold">{value}</dd>
    </div>
  );
}
