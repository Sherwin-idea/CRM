import {
  Building2Icon,
  HomeIcon,
  PackageIcon,
  SettingsIcon,
  ShoppingBagIcon,
  UsersIcon,
  WarehouseIcon,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

// Main navigation (desktop sidebar). Later phases add Tasks, Deals, Calendar, Projects, Money, Reports.
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/orders", label: "Orders", icon: ShoppingBagIcon },
  { href: "/contacts", label: "Contacts", icon: UsersIcon },
  { href: "/companies", label: "Companies", icon: Building2Icon },
  { href: "/products", label: "Products", icon: PackageIcon },
  { href: "/inventory", label: "Inventory", icon: WarehouseIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** Phones: tabs always visible in the bottom bar (around the ＋ button). Everything else is under "More". */
export const BOTTOM_TABS = ["/", "/orders", "/contacts"];

/** Phones: the ＋ button's quick-add menu. */
export const QUICK_ADD = [
  { href: "/orders/new", label: "New order" },
  { href: "/contacts/new", label: "New contact" },
  { href: "/products/new", label: "New product" },
  { href: "/inventory", label: "Stock adjustment" },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
