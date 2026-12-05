import {
  Building2Icon,
  CalendarIcon,
  ChartColumnIcon,
  FolderKanbanIcon,
  HandshakeIcon,
  HomeIcon,
  ListTodoIcon,
  PackageIcon,
  SettingsIcon,
  ShoppingBagIcon,
  UsersIcon,
  WalletIcon,
  WarehouseIcon,
  type LucideIcon,
} from "lucide-react";

export type NavItem = { href: string; label: string; icon: LucideIcon };

// Main navigation (desktop sidebar).
export const NAV_ITEMS: NavItem[] = [
  { href: "/", label: "Home", icon: HomeIcon },
  { href: "/tasks", label: "Tasks", icon: ListTodoIcon },
  { href: "/calendar", label: "Calendar", icon: CalendarIcon },
  { href: "/contacts", label: "Contacts", icon: UsersIcon },
  { href: "/companies", label: "Companies", icon: Building2Icon },
  { href: "/deals", label: "Deals", icon: HandshakeIcon },
  { href: "/projects", label: "Projects", icon: FolderKanbanIcon },
  { href: "/orders", label: "Orders", icon: ShoppingBagIcon },
  { href: "/products", label: "Products", icon: PackageIcon },
  { href: "/inventory", label: "Inventory", icon: WarehouseIcon },
  { href: "/money", label: "Money", icon: WalletIcon },
  { href: "/reports", label: "Reports", icon: ChartColumnIcon },
  { href: "/settings", label: "Settings", icon: SettingsIcon },
];

/** Phones: tabs always visible in the bottom bar (around the ＋ button). Everything else is under "More". */
export const BOTTOM_TABS = ["/", "/tasks", "/contacts"];

/** Phones: the ＋ button's quick-add menu. */
export const QUICK_ADD = [
  { href: "/tasks/new", label: "New task" },
  { href: "/contacts/new", label: "New contact" },
  { href: "/orders/new", label: "New order" },
  { href: "/money/entries/new", label: "Add expense" },
  { href: "/deals/new", label: "New deal" },
  { href: "/inventory", label: "Stock adjustment" },
];

export function isActive(pathname: string, href: string) {
  return href === "/" ? pathname === "/" : pathname === href || pathname.startsWith(`${href}/`);
}
