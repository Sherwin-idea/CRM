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
  contact_id: string;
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

export function contactName(c: Pick<Contact, "first_name" | "last_name">): string {
  return [c.first_name, c.last_name].filter(Boolean).join(" ");
}
