"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { changeOrderStatus } from "@/app/(app)/orders/actions";
import { ORDER_STATUS_LABELS, type OrderStatus } from "@/lib/types";

// The usual next steps from each status, plus what each change does behind the scenes.
const NEXT: Record<OrderStatus, OrderStatus[]> = {
  paid: ["in_production", "shipped", "cancelled", "refunded"],
  in_production: ["shipped", "cancelled", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: ["paid"],
  refunded: ["paid"],
};

const CONFIRM: Partial<Record<OrderStatus, string>> = {
  cancelled: "Cancel this order? Its income, cost and fees will be removed, and any in-house stock put back.",
  refunded: "Mark as refunded? Income and cost of goods are removed (fees stay as an expense), and in-house stock is put back.",
  shipped: "Mark as shipped? In-house items will be taken out of stock.",
};

export function StatusChanger({ orderId, status }: { orderId: string; status: OrderStatus }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-2">
      {NEXT[status].map((next) => (
        <Button
          key={next}
          size="sm"
          variant={next === "cancelled" || next === "refunded" ? "outline" : "default"}
          disabled={pending}
          onClick={() => {
            if (CONFIRM[next] && !confirm(CONFIRM[next])) return;
            start(async () => {
              const r = await changeOrderStatus(orderId, next);
              if (r?.error) toast.error(r.error);
              else toast.success(`Marked ${ORDER_STATUS_LABELS[next].toLowerCase()}`);
            });
          }}
        >
          {next === "paid" ? "Restore as paid" : `Mark ${ORDER_STATUS_LABELS[next].toLowerCase()}`}
        </Button>
      ))}
    </div>
  );
}
