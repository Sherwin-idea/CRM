import { cn } from "@/lib/utils";

/** Coloured circle with a person's initial. Used wherever we show who owns or created something. */
export function PersonAvatar({
  name,
  color,
  className,
}: {
  name: string;
  color: string;
  className?: string;
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "inline-flex size-8 shrink-0 items-center justify-center rounded-full text-sm font-semibold text-white",
        className,
      )}
      style={{ backgroundColor: color }}
    >
      {name.trim().charAt(0).toUpperCase() || "?"}
    </span>
  );
}
