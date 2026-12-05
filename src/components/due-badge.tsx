import { Badge } from "@/components/ui/badge";
import { DUE_LABELS, dueStatus, formatDate, type DueStatus } from "@/lib/dates";
import { cn } from "@/lib/utils";

const STYLES: Record<DueStatus, string> = {
  overdue: "bg-red-100 text-red-900 dark:bg-red-500/20 dark:text-red-200",
  today: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  week: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200",
  later: "bg-muted text-muted-foreground",
};

/** Colour-coded due date: red = overdue, amber = today, blue = this week. Used throughout the app. */
export function DueBadge({ date, prefix }: { date: string; prefix?: string }) {
  const status = dueStatus(date);
  return (
    <Badge variant="secondary" className={cn("border-transparent font-normal", STYLES[status])}>
      {prefix ? `${prefix} ` : ""}
      {formatDate(date)} · {DUE_LABELS[status]}
    </Badge>
  );
}
