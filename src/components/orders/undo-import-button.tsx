"use client";

import { useTransition } from "react";
import { Undo2Icon } from "lucide-react";
import { toast } from "sonner";
import { undoImport } from "@/app/(app)/orders/import/actions";
import { Button } from "@/components/ui/button";

/** Removes everything one import added (orders, and new contacts/products nothing else uses). */
export function UndoImportButton({ id, label }: { id: string; label: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={pending}
      onClick={() => {
        if (!confirm(`Undo the import of ${label}? Its orders are deleted (stock and money entries are put back), plus any contacts and products it added that nothing else uses.`)) return;
        start(async () => {
          const r = await undoImport(id);
          if ("error" in r) toast.error(r.error);
          else toast.success(r.ok);
        });
      }}
    >
      <Undo2Icon /> {pending ? "Undoing…" : "Undo"}
    </Button>
  );
}
