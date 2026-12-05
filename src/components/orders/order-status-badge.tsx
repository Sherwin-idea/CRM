import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/types";

const STYLES: Record<OrderStatus, string> = {
  paid: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200",
  in_production: "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200",
  shipped: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  delivered: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  cancelled: "bg-muted text-muted-foreground line-through",
  refunded: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent", STYLES[status])}>
      {ORDER_STATUS_LABELS[status]}
    </Badge>
  );
}
