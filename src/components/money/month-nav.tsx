import Link from "next/link";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { addMonths, monthLabel } from "@/lib/months";
import { cn } from "@/lib/utils";

/** ‹ December 2026 › — keeps the rest of the address and changes ?month=. */
export function MonthNav({ month, basePath, params = {} }: { month: string; basePath: string; params?: Record<string, string | undefined> }) {
  const href = (m: string) => {
    const qs = new URLSearchParams(Object.entries({ ...params, month: m }).filter(([, v]) => v) as [string, string][]);
    return `${basePath}?${qs.toString()}`;
  };
  return (
    <div className="flex items-center gap-1">
      <Link href={href(addMonths(month, -1))} aria-label="Previous month" className={cn(buttonVariants({ variant: "outline", size: "icon-sm" }))}>
        <ChevronLeftIcon />
      </Link>
      <span className="min-w-36 text-center text-sm font-medium">{monthLabel(month)}</span>
      <Link href={href(addMonths(month, 1))} aria-label="Next month" className={cn(buttonVariants({ variant: "outline", size: "icon-sm" }))}>
        <ChevronRightIcon />
      </Link>
    </div>
  );
}
