// Shapes of database rows, plus the dropdown choices and their display labels.
// Keep in sync with supabase/migrations.

export type Profile = {
  id: string;
  display_name: string;
  color: string;
  sort_order: number;
};

export type Company = {
  id: string;
  name: string;
  website: string | null;
  phone: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export const CONTACT_TYPES = ["customer", "supplier", "partner", "other"] as const;
export type ContactType = (typeof CONTACT_TYPES)[number];
export const CONTACT_TYPE_LABELS: Record<ContactType, string> = {
  customer: "Customer",
  supplier: "Supplier",
  partner: "Partner",
  other: "Other",
};

export const CONTACT_STATUSES = ["lead", "customer", "repeat_customer", "inactive"] as const;
export type ContactStatus = (typeof CONTACT_STATUSES)[number];
export const CONTACT_STATUS_LABELS: Record<ContactStatus, string> = {
  lead: "Lead",
  customer: "Customer",
  repeat_customer: "Repeat customer",
  inactive: "Inactive",
};

// Where a contact came from. Free text in the database, so new sources can be added here any time.
export const CONTACT_SOURCES = [
  "Online store",
  "Instagram",
  "TikTok",
  "Facebook",
  "Etsy",
  "Referral",
  "Market / event",
  "Email",
  "Website",
  "Other",
] as const;

export type Contact = {
  id: string;
  first_name: string;
  last_name: string | null;
  company_id: string | null;
  role: string | null;
  email: string | null;
  phone: string | null;
  tags: string[];
  type: ContactType;
  source: string | null;
  status: ContactStatus;
  owner_id: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
};

export type ContactWithCompany = Contact & { company: Pick<Company, "id" | "name"> | null };

export const INTERACTION_TYPES = ["email", "call", "dm", "meeting", "note"] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];
export const INTERACTION_TYPE_LABELS: Record<InteractionType, string> = {
  email: "Email",
  call: "Call",
  dm: "DM",
  meeting: "Meeting",
  note: "Note",
};

export type Interaction = {
  id: string;
  contact_id: string | null;
  deal_id: string | null;
  type: InteractionType;
  occurred_at: string;
  summary: string;
  follow_up_date: string | null;
  follow_up_done: boolean;
  created_by: string | null;
  created_at: string;
};

// ─── Phase 2: products, orders, inventory ─────────────────────

export type SalesChannel = {
  id: string;
  name: string;
  fee_percent: number;
  fee_fixed_cents: number;
  is_default: boolean;
  active: boolean;
  sort_order: number;
};

export const FULFILLMENT_LABELS = { pod: "Print-on-demand", inhouse: "In-house" } as const;
export type Fulfillment = keyof typeof FULFILLMENT_LABELS;

export type Product = {
  id: string;
  name: string;
  sku: string | null;
  category: string | null;
  photo_path: string | null;
  price_cents: number;
  fulfillment: Fulfillment;
  active: boolean;
  pod_base_cost_cents: number | null;
  pod_shipping_cost_cents: number | null;
  pod_provider: string | null;
  unit_cost_cents: number | null;
  stock_qty: number;
  reorder_level: number | null;
  supplier_id: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
};

export const POD_PROVIDERS = ["Printful", "Printify", "Gelato", "Gooten", "Apliiq", "Prodigi", "Other"];

export const ORDER_STATUSES = ["paid", "in_production", "shipped", "delivered", "cancelled", "refunded"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export const ORDER_STATUS_LABELS: Record<OrderStatus, string> = {
  paid: "Paid",
  in_production: "In production",
  shipped: "Shipped",
  delivered: "Delivered",
  cancelled: "Cancelled",
  refunded: "Refunded",
};
/** Orders in these statuses count as sales (income, COGS, customer history). */
export const ACTIVE_ORDER_STATUSES: OrderStatus[] = ["paid", "in_production", "shipped", "delivered"];

export type Order = {
  id: string;
  order_number: number;
  contact_id: string | null;
  channel_id: string | null;
  order_date: string;
  status: OrderStatus;
  subtotal_cents: number;
  discount_cents: number;
  shipping_charged_cents: number;
  tax_cents: number;
  fees_cents: number;
  total_cents: number;
  tracking_number: string | null;
  notes: string | null;
  external_ref: string | null; // the store's own order number (imported orders)
  import_id: string | null;
  created_by: string | null;
  created_at: string;
};

export type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  description: string;
  quantity: number;
  unit_price_cents: number;
  fulfillment: Fulfillment;
  unit_cost_cents: number;
  sort_order: number;
};

export const STOCK_REASON_LABELS = {
  sale: "Sold",
  sale_reversal: "Returned to stock (order cancelled/refunded)",
  restock: "Restock",
  damaged: "Damaged",
  count_correction: "Count correction",
  sample: "Sample / giveaway",
  other: "Other",
} as const;
export type StockReason = keyof typeof STOCK_REASON_LABELS;
/** Reasons a person can pick when adjusting stock by hand. */
export const MANUAL_STOCK_REASONS: StockReason[] = ["count_correction", "damaged", "sample", "other"];

// ─── Phase 3: tasks, deals, calendar ──────────────────────────

export const TASK_STATUSES = ["todo", "in_progress", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_STATUS_LABELS: Record<TaskStatus, string> = {
  todo: "To do",
  in_progress: "In progress",
  done: "Done",
};

export const TASK_PRIORITIES = ["high", "medium", "low"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_PRIORITY_LABELS: Record<TaskPriority, string> = { high: "High", medium: "Medium", low: "Low" };

export type Task = {
  id: string;
  title: string;
  description: string | null;
  assignee_id: string | null;
  contact_id: string | null;
  deal_id: string | null;
  product_id: string | null;
  project_id: string | null;
  priority: TaskPriority;
  status: TaskStatus;
  due_date: string | null;
  position: number;
  completed_at: string | null;
  created_by: string | null;
  created_at: string;
};

/** A task plus the names of whatever it's linked to (for lists and cards). */
export type TaskWithLinks = Task & {
  contact: { id: string; first_name: string; last_name: string | null } | null;
  deal: { id: string; name: string } | null;
  product: { id: string; name: string } | null;
  project: { id: string; name: string } | null;
};

export const DEAL_STAGES = ["new", "contacted", "proposal", "negotiation", "won", "lost"] as const;
export type DealStage = (typeof DEAL_STAGES)[number];
export const DEAL_STAGE_LABELS: Record<DealStage, string> = {
  new: "New",
  contacted: "Contacted",
  proposal: "Proposal",
  negotiation: "Negotiation",
  won: "Won",
  lost: "Lost",
};
export const OPEN_DEAL_STAGES: DealStage[] = ["new", "contacted", "proposal", "negotiation"];

export type Deal = {
  id: string;
  name: string;
  contact_id: string | null;
  value_cents: number;
  stage: DealStage;
  owner_id: string | null;
  expected_close: string | null;
  position: number;
  closed_at: string | null;
  notes: string | null;
  created_by: string | null;
  created_at: string;
};

export type DealWithContact = Deal & {
  contact: { id: string; first_name: string; last_name: string | null; company: { name: string } | null } | null;
};

export const EVENT_KINDS = ["event", "launch", "meeting", "market", "other"] as const;
export type EventKind = (typeof EVENT_KINDS)[number];
export const EVENT_KIND_LABELS: Record<EventKind, string> = {
  event: "Event",
  launch: "Product launch",
  meeting: "Meeting",
  market: "Market / pop-up",
  other: "Other",
};

export type CalendarEvent = {
  id: string;
  title: string;
  description: string | null;
  kind: EventKind;
  all_day: boolean;
  starts_at: string;
  ends_at: string | null;
  location: string | null;
  contact_id: string | null;
  deal_id: string | null;
  product_id: string | null;
};

// ─── Phase 4: money, budgets, projects ───────────────────────

export type AppSettings = { gst_enabled: boolean; gst_rate: number };

export type LedgerKind = "income" | "expense";
export type LedgerCategory = {
  id: string;
  name: string;
  kind: LedgerKind;
  affects_profit: boolean;
  system_key: string | null;
  sort_order: number;
};

export const LEDGER_SOURCE_LABELS = { manual: "Entered by hand", order: "From an order", restock: "From a restock" } as const;
export type LedgerSource = keyof typeof LEDGER_SOURCE_LABELS;

export type LedgerEntry = {
  id: string;
  entry_date: string;
  kind: LedgerKind;
  category_id: string;
  amount_cents: number;
  gst_cents: number;
  description: string | null;
  source: LedgerSource;
  order_id: string | null;
  restock_id: string | null;
  project_id: string | null;
  created_by: string | null;
  created_at: string;
};

export type LedgerEntryWithLinks = LedgerEntry & {
  category: Pick<LedgerCategory, "id" | "name" | "kind" | "affects_profit"> | null;
  order: { id: string; order_number: number } | null;
  project: { id: string; name: string } | null;
};

export const PROJECT_STATUSES = ["planning", "active", "on_hold", "completed", "cancelled"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  planning: "Planning",
  active: "Active",
  on_hold: "On hold",
  completed: "Completed",
  cancelled: "Cancelled",
};

export type Project = {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  owner_id: string | null;
  start_date: string | null;
  due_date: string | null;
  budget_cents: number | null;
  created_by: string | null;
  created_at: string;
};

export type ProjectUpdate = { id: string; project_id: string; body: string; created_by: string | null; created_at: string };

export function contactName(c: Pick<Contact, "first_name" | "last_name">): string {
  return [c.first_name, c.last_name].filter(Boolean).join(" ");
}
