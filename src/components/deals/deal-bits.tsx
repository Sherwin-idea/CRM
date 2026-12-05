"use client";

import Link from "next/link";
import { useTransition } from "react";
import { CalendarClockIcon } from "lucide-react";
import { toast } from "sonner";
import { Kanban } from "@/components/kanban";
import { PersonAvatar } from "@/components/person-avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { moveDeal } from "@/app/(app)/deals/actions";
import { dueStatus, formatDate } from "@/lib/dates";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";
import {
  DEAL_STAGES,
  DEAL_STAGE_LABELS,
  OPEN_DEAL_STAGES,
  contactName,
  type DealStage,
  type DealWithContact,
  type Profile,
} from "@/lib/types";

const STAGE_STYLES: Record<DealStage, string> = {
  new: "bg-muted text-foreground",
  contacted: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200",
  proposal: "bg-violet-100 text-violet-900 dark:bg-violet-500/20 dark:text-violet-200",
  negotiation: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  won: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  lost: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
};

export function StageBadge({ stage }: { stage: DealStage }) {
  return <Badge variant="secondary" className={cn("border-transparent", STAGE_STYLES[stage])}>{DEAL_STAGE_LABELS[stage]}</Badge>;
}

/** Expected close date, in red when it has passed on a deal that's still open. */
export function CloseDate({ deal }: { deal: Pick<DealWithContact, "expected_close" | "stage"> }) {
  if (!deal.expected_close) return null;
  const late = OPEN_DEAL_STAGES.includes(deal.stage) && dueStatus(deal.expected_close) === "overdue";
  return (
    <span className={cn("flex items-center gap-1 text-xs text-muted-foreground", late && "font-medium text-destructive")}>
      <CalendarClockIcon className="size-3" /> {late ? "Was due " : "Close "}{formatDate(deal.expected_close)}
    </span>
  );
}

export function DealCard({ deal, owner }: { deal: DealWithContact; owner?: Profile }) {
  return (
    <div className="rounded-lg border bg-background p-3 text-sm shadow-xs">
      <div className="flex items-start gap-2">
        <Link href={`/deals/${deal.id}`} className="min-w-0 flex-1 font-medium hover:underline">{deal.name}</Link>
        {owner && <PersonAvatar name={owner.display_name} color={owner.color} className="size-5 text-[10px]" />}
      </div>
      <p className="mt-1 font-semibold">{formatMoney(deal.value_cents)}</p>
      {deal.contact && (
        <p className="truncate text-xs text-muted-foreground">
          {contactName(deal.contact)}{deal.contact.company ? ` · ${deal.contact.company.name}` : ""}
        </p>
      )}
      <div className="mt-1.5"><CloseDate deal={deal} /></div>
    </div>
  );
}

export function DealsBoard({ deals, people }: { deals: DealWithContact[]; people: Profile[] }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  return (
    <Kanban
      columns={DEAL_STAGES.map((s) => ({
        id: s,
        title: DEAL_STAGE_LABELS[s],
        tone: s === "won" ? "success" : s === "lost" ? "muted" : "default",
      }))}
      items={deals.map((d) => ({ ...d, column: d.stage }))}
      columnSummary={(_, list) =>
        `${list.length} · ${formatMoney(list.reduce((s, d) => s + d.value_cents, 0))}`
      }
      renderCard={(d) => <DealCard deal={d} owner={d.owner_id ? byId.get(d.owner_id) : undefined} />}
      onMove={moveDeal}
    />
  );
}

/** Stage buttons on a deal's page (an alternative to dragging on the board). */
export function StagePicker({ dealId, stage }: { dealId: string; stage: DealStage }) {
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-wrap gap-1.5">
      {DEAL_STAGES.map((s) => (
        <Button
          key={s}
          size="sm"
          variant={s === stage ? "default" : "outline"}
          disabled={pending || s === stage}
          onClick={() =>
            start(async () => {
              const r = await moveDeal(dealId, s);
              if (r?.error) toast.error(r.error);
              else toast.success(`Moved to ${DEAL_STAGE_LABELS[s]}`);
            })
          }
        >
          {DEAL_STAGE_LABELS[s]}
        </Button>
      ))}
    </div>
  );
}
