"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { PlusIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { NAV_ITEMS, isActive } from "./nav-items";

/** Left-hand menu on tablets and desktops. */
export function SidebarNav() {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-1">
      {NAV_ITEMS.map(({ href, label, icon: Icon }) => (
        <Link
          key={href}
          href={href}
          className={cn(
            "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground",
            isActive(pathname, href) && "bg-muted text-foreground",
          )}
        >
          <Icon className="size-4" />
          {label}
        </Link>
      ))}
    </nav>
  );
}

/** Tab bar along the bottom of the screen on phones, with a quick "add contact" button. */
export function BottomNav() {
  const pathname = usePathname();
  const [home, contacts, companies, settings] = NAV_ITEMS;
  const left = [home, contacts];
  const right = [companies, settings];

  const tab = ({ href, label, icon: Icon }: (typeof NAV_ITEMS)[number]) => (
    <Link
      key={href}
      href={href}
      className={cn(
        "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground",
        isActive(pathname, href) && "text-foreground",
      )}
    >
      <Icon className="size-5" />
      {label}
    </Link>
  );

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {left.map(tab)}
      <div className="flex flex-1 items-center justify-center">
        <Link
          href="/contacts/new"
          aria-label="New contact"
          className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md"
        >
          <PlusIcon className="size-5" />
        </Link>
      </div>
      {right.map(tab)}
    </nav>
  );
}
