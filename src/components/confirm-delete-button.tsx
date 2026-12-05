"use client";

import { useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

/**
 * Delete button that asks first. `onDelete` is a server action: it usually redirects afterwards,
 * or returns { error } to show a message instead (e.g. "can't delete, it's used on orders").
 */
export function ConfirmDeleteButton({
  onDelete,
  what,
  warning,
}: {
  onDelete: () => Promise<void | { error: string }>;
  what: string;
  warning?: string;
}) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="destructive"
      disabled={pending}
      onClick={() => {
        const msg = `Delete ${what}?${warning ? ` ${warning}` : ""} This can't be undone.`;
        if (!confirm(msg)) return;
        start(async () => {
          const result = await onDelete();
          if (result?.error) toast.error(result.error);
        });
      }}
    >
      <Trash2Icon /> {pending ? "Deleting…" : "Delete"}
    </Button>
  );
}
