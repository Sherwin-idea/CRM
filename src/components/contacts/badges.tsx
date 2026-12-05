import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { CONTACT_STATUS_LABELS, type ContactStatus } from "@/lib/types";

const STATUS_STYLES: Record<ContactStatus, string> = {
  lead: "bg-amber-100 text-amber-900 dark:bg-amber-500/20 dark:text-amber-200",
  customer: "bg-blue-100 text-blue-900 dark:bg-blue-500/20 dark:text-blue-200",
  repeat_customer: "bg-emerald-100 text-emerald-900 dark:bg-emerald-500/20 dark:text-emerald-200",
  inactive: "bg-muted text-muted-foreground",
};

export function StatusBadge({ status }: { status: ContactStatus }) {
  return (
    <Badge variant="secondary" className={cn("border-transparent", STATUS_STYLES[status])}>
      {CONTACT_STATUS_LABELS[status]}
    </Badge>
  );
}

export function TagList({ tags }: { tags: string[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1">
      {tags.map((t) => (
        <Badge key={t} variant="outline" className="font-normal">
          {t}
        </Badge>
      ))}
    </div>
  );
}
