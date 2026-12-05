"use client";

import { useTransition } from "react";
import { Trash2Icon } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Delete button that asks first. `onDelete` is a server action (usually redirects afterwards). */
export function ConfirmDeleteButton({
  onDelete,
  what,
  warning,
}: {
  onDelete: () => Promise<void>;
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
        if (confirm(msg)) start(() => onDelete());
      }}
    >
      <Trash2Icon /> {pending ? "Deleting…" : "Delete"}
    </Button>
  );
}
