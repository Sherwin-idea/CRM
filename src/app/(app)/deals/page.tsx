import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { DealsBoard } from "@/components/deals/deal-bits";
import { PageHeader } from "@/components/page-header";
import { UrlFilters } from "@/components/url-filters";
import { getCurrentProfile, getProfiles } from "@/lib/auth";
import { listDeals } from "@/lib/data/deals";
import { daysAgoMs } from "@/lib/dates";
import { formatMoney, formatPercent } from "@/lib/money";
import { OPEN_DEAL_STAGES } from "@/lib/types";

export const metadata = { title: "Deals" };

const CLOSED_DAYS_ON_BOARD = 90;

// The pipeline: wholesale, bulk orders, collaborations and retail-partner opportunities.
export default async function DealsPage({ searchParams }: PageProps<"/deals">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const [me, people] = await Promise.all([getCurrentProfile(), getProfiles()]);
  const who = one("owner") ?? "";
  const deals = await listDeals({ owner: who === "me" ? me.id : who || undefined, q: one("q") });

  // Won/lost deals stay on the board for 90 days, then only show in reports.
  const cutoff = daysAgoMs(CLOSED_DAYS_ON_BOARD);
  const onBoard = deals.filter((d) => !d.closed_at || Date.parse(d.closed_at) > cutoff);
  const open = deals.filter((d) => OPEN_DEAL_STAGES.includes(d.stage));
  const won = deals.filter((d) => d.stage === "won").length;
  const lost = deals.filter((d) => d.stage === "lost").length;

  return (
    <>
      <PageHeader
        title="Deals"
        description={
          `${open.length} open · ${formatMoney(open.reduce((s, d) => s + d.value_cents, 0))} in the pipeline` +
          (won + lost ? ` · win rate ${formatPercent(won, won + lost)}` : "")
        }
        actions={
          <ButtonLink href="/deals/new">
            <PlusIcon /> Add deal
          </ButtonLink>
        }
      />
      <UrlFilters
        placeholder="Search deals…"
        filters={[
          {
            key: "owner",
            label: "Owner",
            all: "Everyone's deals",
            options: [
              { value: "me", label: "My deals" },
              ...people.filter((p) => p.id !== me.id).map((p) => ({ value: p.id, label: `${p.display_name}'s deals` })),
              { value: "none", label: "No owner" },
            ],
          },
        ]}
      />
      <DealsBoard deals={onBoard} people={people} />
      <p className="text-xs text-muted-foreground">
        Drag deals between stages (on a phone, press and hold a card first). Won and lost deals stay here for{" "}
        {CLOSED_DAYS_ON_BOARD} days. Regular customer purchases belong in Orders, not here.
      </p>
    </>
  );
}
