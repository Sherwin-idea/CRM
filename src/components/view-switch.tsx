import Link from "next/link";
import { cn } from "@/lib/utils";

/** "List | Board" style switch that keeps the rest of the page address (filters) intact. */
export function ViewSwitch({
  current,
  views,
  basePath,
  params,
}: {
  current: string;
  views: { id: string; label: string }[];
  basePath: string;
  params: Record<string, string | undefined>;
}) {
  return (
    <div className="inline-flex rounded-lg border p-0.5 text-sm" role="tablist">
      {views.map((v, i) => {
        const next = new URLSearchParams(Object.entries(params).filter(([, val]) => val) as [string, string][]);
        if (i === 0) next.delete("view");
        else next.set("view", v.id);
        const qs = next.toString();
        return (
          <Link
            key={v.id}
            role="tab"
            aria-selected={current === v.id}
            href={`${basePath}${qs ? `?${qs}` : ""}`}
            className={cn(
              "rounded-md px-3 py-1 font-medium text-muted-foreground",
              current === v.id && "bg-muted text-foreground",
            )}
          >
            {v.label}
          </Link>
        );
      })}
    </div>
  );
}
