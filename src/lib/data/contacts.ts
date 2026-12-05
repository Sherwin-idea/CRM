import "server-only";
import { createClient } from "@/lib/supabase/server";
import {
  CONTACT_STATUSES,
  CONTACT_TYPES,
  type Contact,
  type ContactWithCompany,
} from "@/lib/types";

export type ContactQuery = {
  q?: string;
  type?: string;
  status?: string;
  owner?: string;
  tag?: string;
  sort?: string;
};

const CONTACT_WITH_COMPANY = "*, company:companies(id, name)";

export async function listContacts(query: ContactQuery): Promise<ContactWithCompany[]> {
  const supabase = await createClient();
  let req = supabase.from("contacts").select(CONTACT_WITH_COMPANY).limit(500);

  // Characters that have special meaning in the database filter syntax are removed from searches.
  const q = query.q?.replace(/[,()%*\\"]/g, " ").trim();
  if (q) {
    const { data: companies } = await supabase.from("companies").select("id").ilike("name", `%${q}%`);
    const companyIds = (companies ?? []).map((c) => c.id);
    const ors = [`first_name.ilike.%${q}%`, `last_name.ilike.%${q}%`, `email.ilike.%${q}%`];
    // "Jane Doe" → match first + last name together too
    const [first, ...rest] = q.split(/\s+/);
    if (rest.length) ors.push(`and(first_name.ilike.%${first}%,last_name.ilike.%${rest.join(" ")}%)`);
    if (companyIds.length) ors.push(`company_id.in.(${companyIds.join(",")})`);
    req = req.or(ors.join(","));
  }
  if (query.type && CONTACT_TYPES.includes(query.type as never)) req = req.eq("type", query.type);
  if (query.status && CONTACT_STATUSES.includes(query.status as never)) req = req.eq("status", query.status);
  if (query.owner === "none") req = req.is("owner_id", null);
  else if (query.owner) req = req.eq("owner_id", query.owner);
  if (query.tag) req = req.contains("tags", [query.tag]);

  if (query.sort === "recent") req = req.order("updated_at", { ascending: false });
  else if (query.sort === "newest") req = req.order("created_at", { ascending: false });
  else req = req.order("first_name").order("last_name", { nullsFirst: true });

  const { data, error } = await req;
  if (error) throw new Error(error.message);
  return (data ?? []) as ContactWithCompany[];
}

export async function getContact(id: string): Promise<ContactWithCompany | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select(CONTACT_WITH_COMPANY).eq("id", id).maybeSingle();
  return (data as ContactWithCompany) ?? null;
}

/** Every tag in use, alphabetically (for the tag filter). */
export async function listTags(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("tags");
  const all = new Set<string>();
  (data as Pick<Contact, "tags">[] | null)?.forEach((r) => r.tags.forEach((t) => all.add(t)));
  return [...all].sort();
}

/** Contacts marked as suppliers, for supplier pickers. */
export async function listSuppliers(): Promise<{ id: string; name: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("contacts")
    .select("id, first_name, last_name, company:companies(name)")
    .eq("type", "supplier")
    .order("first_name");
  return ((data ?? []) as unknown as (Pick<Contact, "id" | "first_name" | "last_name"> & { company: { name: string } | null })[]).map(
    (c) => ({
      id: c.id,
      name: [c.first_name, c.last_name].filter(Boolean).join(" ") + (c.company ? ` (${c.company.name})` : ""),
    }),
  );
}

/** Every contact, for "customer" pickers on orders. */
export async function listContactOptions(): Promise<{ id: string; name: string; email: string | null }[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("contacts").select("id, first_name, last_name, email").order("first_name").limit(2000);
  return (data ?? []).map((c) => ({
    id: c.id,
    name: [c.first_name, c.last_name].filter(Boolean).join(" "),
    email: c.email,
  }));
}

export async function listCompanyNames(): Promise<string[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("companies").select("name").order("name");
  return (data ?? []).map((c) => c.name);
}
