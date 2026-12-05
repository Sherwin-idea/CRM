"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { EllipsisIcon, PlusIcon } from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { BOTTOM_TABS, NAV_ITEMS, QUICK_ADD, isActive, type NavItem } from "./nav-items";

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

const tabClass = "flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium text-muted-foreground";

/** Tab bar along the bottom of the screen on phones: Home · Orders · ＋ · Contacts · More. */
export function BottomNav() {
  const pathname = usePathname();
  const tabs = BOTTOM_TABS.map((href) => NAV_ITEMS.find((n) => n.href === href)!);
  const more = NAV_ITEMS.filter((n) => !BOTTOM_TABS.includes(n.href));
  const moreActive = more.some((n) => isActive(pathname, n.href));

  const tab = ({ href, label, icon: Icon }: NavItem) => (
    <Link key={href} href={href} className={cn(tabClass, isActive(pathname, href) && "text-foreground")}>
      <Icon className="size-5" />
      {label}
    </Link>
  );

  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 flex items-stretch border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {tab(tabs[0])}
      {tab(tabs[1])}
      <div className="flex flex-1 items-center justify-center">
        <DropdownMenu>
          <DropdownMenuTrigger
            aria-label="Quick add"
            className="flex size-11 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md outline-none"
          >
            <PlusIcon className="size-5" />
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" className="min-w-44">
            <DropdownMenuGroup>
              <DropdownMenuLabel>Quick add</DropdownMenuLabel>
              {QUICK_ADD.map((q) => (
                <DropdownMenuItem key={q.href} render={<Link href={q.href} />}>
                  {q.label}
                </DropdownMenuItem>
              ))}
            </DropdownMenuGroup>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
      {tab(tabs[2])}
      <DropdownMenu>
        <DropdownMenuTrigger className={cn(tabClass, "outline-none", moreActive && "text-foreground")}>
          <EllipsisIcon className="size-5" />
          More
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top" align="end" className="min-w-44">
          {more.map(({ href, label, icon: Icon }) => (
            <DropdownMenuItem key={href} render={<Link href={href} />}>
              <Icon /> {label}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </nav>
  );
}
