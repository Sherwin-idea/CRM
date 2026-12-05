import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { PROJECT_STATUS_LABELS, type ProjectStatus } from "@/lib/types";

const STYLES: Record<ProjectStatus, string> = {
  planning: "bg-muted text-foreground",
  active: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200",
  on_hold: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  completed: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  cancelled: "bg-muted text-muted-foreground line-through",
};

export function ProjectStatusBadge({ status }: { status: ProjectStatus }) {
  return <Badge variant="secondary" className={cn("border-transparent", STYLES[status])}>{PROJECT_STATUS_LABELS[status]}</Badge>;
}

/** Thin progress bar with an accessible label. */
export function ProgressBar({ percent, label, tone = "default" }: { percent: number; label: string; tone?: "default" | "danger" }) {
  const p = Math.max(0, Math.min(100, percent));
  return (
    <div role="progressbar" aria-valuenow={p} aria-valuemin={0} aria-valuemax={100} aria-label={label} className="h-2 overflow-hidden rounded-full bg-muted">
      <div className={cn("h-full rounded-full", tone === "danger" ? "bg-destructive" : "bg-primary")} style={{ width: `${p}%` }} />
    </div>
  );
}
