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

export function contactName(c: Pick<Contact, "first_name" | "last_name">): string {
  return [c.first_name, c.last_name].filter(Boolean).join(" ");
}
