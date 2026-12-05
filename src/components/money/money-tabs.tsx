"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TABS = [
  { href: "/money", label: "Overview" },
  { href: "/money/entries", label: "Entries" },
  { href: "/money/budget", label: "Budget" },
];

export function MoneyTabs() {
  const pathname = usePathname();
  return (
    <nav className="mb-6 inline-flex rounded-lg border p-0.5 text-sm" aria-label="Money sections">
      {TABS.map((t) => {
        const active = t.href === "/money" ? pathname === "/money" : pathname.startsWith(t.href);
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? "page" : undefined}
            className={cn("rounded-md px-3 py-1 font-medium text-muted-foreground", active && "bg-muted text-foreground")}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
