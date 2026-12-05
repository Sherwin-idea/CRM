"use client";

import { useActionState, useEffect, useTransition } from "react";
import { CopyIcon } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { copyPreviousBudget, saveBudget } from "@/app/(app)/money/actions";
import { keepFormValues } from "@/lib/keep-form-values";
import { centsToInput, formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import type { LedgerKind } from "@/lib/types";

export type BudgetLine = { id: string; name: string; kind: LedgerKind; affectsProfit: boolean; planned: number | null; actual: number };

export function BudgetForm({ month, previousMonth, previousLabel, lines }: { month: string; previousMonth: string; previousLabel: string; lines: BudgetLine[] }) {
  const [state, action, pending] = useActionState(saveBudget.bind(null, month), undefined);
  const [copying, startCopy] = useTransition();
  useEffect(() => {
    if (state?.ok) toast.success("Budget saved");
  }, [state?.ok]);

  return (
    <form action={action} onSubmit={keepFormValues(action)} className="flex flex-col gap-6">
      {(["expense", "income"] as const).map((kind) => {
        const rows = lines.filter((l) => l.kind === kind);
        const planned = rows.reduce((s, r) => s + (r.planned ?? 0), 0);
        const actual = rows.reduce((s, r) => s + r.actual, 0);
        return (
          <section key={kind}>
            <div className="mb-2 flex items-baseline justify-between gap-2">
              <h2 className="text-sm font-semibold">{kind === "expense" ? "Expenses" : "Income"}</h2>
              <p className="text-xs text-muted-foreground">
                Planned {formatMoney(planned)} · actual {formatMoney(actual)}
              </p>
            </div>
            <div className="overflow-hidden rounded-lg border">
              <div className="hidden grid-cols-[minmax(0,1.6fr)_7rem_6rem_6rem] gap-3 border-b bg-muted/40 px-3 py-2 text-xs font-medium text-muted-foreground sm:grid">
                <span>Category</span>
                <span className="text-right">Planned</span>
                <span className="text-right">Actual</span>
                <span className="text-right">{kind === "expense" ? "Left" : "To go"}</span>
              </div>
              <ul className="divide-y">
                {rows.map((r) => <Line key={r.id} line={r} />)}
              </ul>
            </div>
          </section>
        );
      })}

      {state?.error && <p className="text-sm text-destructive">{state.error}</p>}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" disabled={pending}>{pending ? "Saving…" : "Save budget"}</Button>
        <Button
          type="button"
          variant="outline"
          disabled={copying}
          onClick={() =>
            startCopy(async () => {
              const r = await copyPreviousBudget(month, previousMonth);
              if ("error" in r) toast.error(r.error);
              else toast(r.copied ? `Copied ${r.copied} amounts from ${previousLabel}` : `Nothing to copy from ${previousLabel}`);
            })
          }
        >
          <CopyIcon /> Copy {previousLabel}&apos;s plan
        </Button>
      </div>
    </form>
  );
}

function Line({ line }: { line: BudgetLine }) {
  const { planned, actual } = line;
  const left = planned === null ? null : planned - actual;
  const pct = planned ? Math.min(100, Math.round((actual / planned) * 100)) : 0;
  const over = line.kind === "expense" && planned !== null && actual > planned;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_7rem] items-center gap-x-3 gap-y-1 px-3 py-2 text-sm sm:grid-cols-[minmax(0,1.6fr)_7rem_6rem_6rem]">
      <label htmlFor={`b-${line.id}`} className="min-w-0">
        <span className="block truncate">{line.name}</span>
        {planned !== null && planned > 0 && (
          <span className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
            <span className={cn("block h-full rounded-full", over ? "bg-destructive" : "bg-primary/70")} style={{ width: `${pct}%` }} />
          </span>
        )}
        {!line.affectsProfit && <span className="block text-xs text-muted-foreground">Cash spent, not counted against profit</span>}
      </label>
      <Input id={`b-${line.id}`} name={`planned:${line.id}`} inputMode="decimal" placeholder="—" defaultValue={planned === null ? "" : centsToInput(planned)} className="h-8 text-right" />
      <span className="text-right tabular-nums text-muted-foreground sm:text-foreground">
        <span className="sm:hidden">Actual </span>{formatMoney(actual)}
      </span>
      <span className={cn("text-right tabular-nums", over && "font-medium text-destructive")}>
        {left === null ? "—" : over ? `${formatMoney(-left)} over` : formatMoney(left)}
      </span>
    </li>
  );
}
