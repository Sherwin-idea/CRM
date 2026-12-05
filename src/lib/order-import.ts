// CSV order import: reading the file, guessing columns, and turning rows into orders.
// Pure functions (no database), used by the import page in the browser and checked again on the server.
import { estimateFee } from "@/lib/money";
import type { OrderStatus } from "@/lib/types";

// ─────────────────────────────────────────────────────────────
// Reading CSV
// ─────────────────────────────────────────────────────────────

/** File bytes → text. Most stores export UTF-8; Excel on Windows often saves Windows-1252. */
export function decodeFile(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** Parses CSV (quotes, "" escapes, line breaks inside quotes; comma, semicolon or tab separated). */
export function parseCsv(text: string): { headers: string[]; rows: string[][] } {
  text = text.replace(/^﻿/, "");
  const firstLine = text.slice(0, text.search(/\r?\n|$/));
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const sep = [",", ";", "\t"].sort((a, b) => count(b) - count(a))[0];

  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') { field += '"'; i++; }
        else quoted = false;
      } else field += ch;
    } else if (ch === '"' && field === "") quoted = true;
    else if (ch === sep) { row.push(field); field = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }

  const nonEmpty = rows.filter((r) => r.some((c) => c.trim() !== ""));
  const headers = (nonEmpty.shift() ?? []).map((h) => h.trim());
  return { headers, rows: nonEmpty };
}

// ─────────────────────────────────────────────────────────────
// Columns
// ─────────────────────────────────────────────────────────────

export const IMPORT_FIELDS = [
  { key: "ref", label: "Order number", required: true, help: "The store's own order number or ID" },
  { key: "date", label: "Order date", required: true },
  { key: "product", label: "Product name", help: "Product name or SKU is needed" },
  { key: "sku", label: "SKU" },
  { key: "quantity", label: "Quantity", help: "1 if not in the file" },
  { key: "price", label: "Item price (each)", required: true },
  { key: "email", label: "Customer email" },
  { key: "name", label: "Customer name" },
  { key: "first_name", label: "Customer first name" },
  { key: "last_name", label: "Customer last name" },
  { key: "shipping", label: "Shipping charged" },
  { key: "discount", label: "Discount" },
  { key: "tax", label: "Tax" },
  { key: "fees", label: "Fees", help: "Estimated from the channel's fee settings if not in the file" },
  { key: "status", label: "Order / payment status", help: "Paid if not in the file" },
  { key: "status2", label: "Shipping status or date shipped" },
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number]["key"];
export type ColumnMapping = Partial<Record<ImportField, string>>;

// Header names used by Shopify, Etsy, WooCommerce, Square and our own template (compared without
// spaces/punctuation, in order of preference).
const SYNONYMS: Record<ImportField, string[]> = {
  ref: ["ordernumber", "orderid", "orderno", "ordernum", "order", "ordername", "name"],
  date: ["orderdate", "saledate", "createdat", "date", "paidat", "datepaid", "purchasedate", "ordercreated", "orderedat"],
  product: ["product", "lineitemname", "itemname", "productname", "item", "itemtitle", "title", "listingtitle"],
  sku: ["sku", "lineitemsku", "itemsku", "productsku", "variantsku"],
  quantity: ["quantity", "lineitemquantity", "qty", "itemquantity"],
  price: ["itemprice", "lineitemprice", "price", "itemcost", "unitprice", "priceeach", "itemsubtotal"],
  email: ["customeremail", "email", "billingemail", "buyeremail", "emailaddress"],
  name: ["customername", "billingname", "fullname", "shipname", "customer", "buyername", "shippingname", "recipientname", "buyer"],
  first_name: ["billingfirstname", "firstname", "shippingfirstname", "customerfirstname"],
  last_name: ["billinglastname", "lastname", "shippinglastname", "customerlastname"],
  shipping: ["shipping", "ordershipping", "ordershippingamount", "shippingcharged", "shippingtotal", "shippingamount", "shippingcost"],
  discount: ["discount", "discountamount", "cartdiscountamount", "orderdiscount", "discounttotal", "discounts"],
  tax: ["tax", "taxes", "salestax", "ordersalestax", "ordertotaltaxamount", "taxtotal", "totaltax"],
  fees: ["fees", "fee", "transactionfees", "processingfees", "totalfees", "paymentfees"],
  status: ["status", "financialstatus", "orderstatus", "paymentstatus"],
  status2: ["fulfillmentstatus", "shippingstatus", "dateshipped", "shippedat", "fulfilledat"],
};

const norm = (h: string) => h.toLowerCase().replace(/[^a-z0-9]/g, "");

/** Picks a column for each field: the remembered choice if that column is in the file, else a guess. */
export function guessMapping(headers: string[], saved?: ColumnMapping | null): ColumnMapping {
  const used = new Set<string>();
  const out: ColumnMapping = {};
  for (const f of IMPORT_FIELDS) {
    const remembered = saved?.[f.key];
    if (remembered && headers.includes(remembered) && !used.has(remembered)) {
      out[f.key] = remembered;
      used.add(remembered);
    }
  }
  for (const f of IMPORT_FIELDS) {
    if (out[f.key]) continue;
    for (const syn of SYNONYMS[f.key]) {
      const h = headers.find((x) => norm(x) === syn && !used.has(x));
      if (h) { out[f.key] = h; used.add(h); break; }
    }
  }
  return out;
}

export function mappingProblems(m: ColumnMapping): string[] {
  const p: string[] = [];
  if (!m.ref) p.push("Pick the column with the order number.");
  if (!m.date) p.push("Pick the column with the order date.");
  if (!m.product && !m.sku) p.push("Pick the column with the product name (or SKU).");
  if (!m.price) p.push("Pick the column with the item price.");
  return p;
}

// ─────────────────────────────────────────────────────────────
// Values
// ─────────────────────────────────────────────────────────────

export type DateOrder = "mdy" | "dmy";
const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

function isoDate(y: number, m: number, d: number): string | null {
  if (y < 100) y += 2000;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d || y < 2000 || y > 2100) return null;
  return `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

/** "2026-12-05 14:03 -0700", "12/05/26", "05.12.2026", "Dec 5, 2026", "5 December 2026" → "2026-12-05". */
export function parseDate(value: string, order: DateOrder): string | null {
  const s = value.trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (m) return isoDate(+m[1], +m[2], +m[3]);
  m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
  if (m) return order === "mdy" ? isoDate(+m[3], +m[1], +m[2]) : isoDate(+m[3], +m[2], +m[1]);
  m = s.match(/^(?:[a-z]+,?\s+)?([a-z]{3,})\.?\s+(\d{1,2}),?\s+(\d{4})/i);
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return isoDate(+m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, +m[2]);
  m = s.match(/^(\d{1,2})\s+([a-z]{3,})\.?,?\s+(\d{4})/i);
  if (m && MONTHS.includes(m[2].slice(0, 3).toLowerCase())) return isoDate(+m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, +m[1]);
  return null;
}

/** Looks at the dates in a column: "dmy" if any first number is over 12, "mdy" if any second is, else unknown. */
export function detectDateOrder(values: string[]): DateOrder | "ambiguous" | "none" {
  let slash = false;
  for (const v of values) {
    const m = v.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})\b/);
    if (!m) continue;
    slash = true;
    if (+m[1] > 12) return "dmy";
    if (+m[2] > 12) return "mdy";
  }
  return slash ? "ambiguous" : "none";
}

/** "$1,234.50", "CA$12", "12.5 CAD", "(3.00)" → cents (always positive). Blank → null. Not a number → NaN. */
export function parseAmount(value: string | undefined): number | null {
  if (value === undefined) return null;
  const s = value.trim();
  if (s === "") return null;
  const cleaned = s.replace(/[^0-9.,-]/g, "").replace(/,(?=\d{3}(\D|$))/g, "").replace(",", ".").replace("-", "");
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return NaN;
  return Math.round(Number(cleaned) * 100);
}

/** Store wording → our status. "unpaid" orders are left out (they aren't sales yet). */
export function mapStatus(status: string, shipping: string): OrderStatus | "unpaid" {
  const t = `${status} ${shipping}`.toLowerCase();
  if (/refund/.test(t) && !/partial/.test(t)) return "refunded";
  if (/cancel|\bvoid|declined|failed|rejected/.test(t)) return "cancelled";
  if (/\bpending\b|unpaid|on[- ]hold|authori[sz]ed|\bdraft\b|abandoned|awaiting payment|not paid/.test(t)) return "unpaid";
  if (/deliver/.test(t)) return "delivered";
  if (/\bfulfilled\b|\bshipped\b|\bcompleted?\b|\bsent\b|in transit/.test(t)) return "shipped";
  if (shipping.trim() && parseDate(shipping, "mdy")) return "shipped"; // a "date shipped" column with a date in it
  if (/production|printing|in progress/.test(t)) return "in_production";
  return "paid";
}

function splitName(full: string): { first: string; last: string } {
  const parts = full.trim().split(/\s+/);
  return { first: parts[0] ?? "", last: parts.slice(1).join(" ") };
}

// ─────────────────────────────────────────────────────────────
// Rows → orders
// ─────────────────────────────────────────────────────────────

export type CatalogProduct = { id: string; name: string; sku: string | null; price_cents: number };

export type ParsedItem = { key: string; name: string; sku: string; quantity: number; unit_price_cents: number };
export type ParsedOrder = {
  ref: string;
  order_date: string | null;
  status: OrderStatus | "unpaid";
  discount_cents: number;
  shipping_charged_cents: number;
  tax_cents: number;
  fees_cents: number;
  fees_estimated: boolean;
  customer: { email: string; first_name: string; last_name: string } | null;
  items: ParsedItem[];
  problems: string[];
  duplicate: boolean;
};

export function productKey(name: string, sku: string) {
  return sku.trim() ? `sku:${sku.trim().toLowerCase()}` : `name:${name.trim().toLowerCase()}`;
}

/** Groups rows by order number (stores export one row per item) and reads each order's values. */
export function buildOrders(
  rows: string[][],
  headers: string[],
  m: ColumnMapping,
  opts: { dateOrder: DateOrder; channel: { fee_percent: number; fee_fixed_cents: number } | null; existingRefs: Set<string> },
): ParsedOrder[] {
  const col = (f: ImportField) => (m[f] ? headers.indexOf(m[f]!) : -1);
  const idx = Object.fromEntries(IMPORT_FIELDS.map((f) => [f.key, col(f.key)])) as Record<ImportField, number>;
  const get = (r: string[], f: ImportField) => (idx[f] >= 0 ? (r[idx[f]] ?? "").trim() : "");

  const groups = new Map<string, string[][]>();
  for (const r of rows) {
    const ref = get(r, "ref").replace(/^#/, "");
    if (!ref) continue;
    if (!groups.has(ref)) groups.set(ref, []);
    groups.get(ref)!.push(r);
  }

  const orders: ParsedOrder[] = [];
  for (const [ref, rs] of groups) {
    const problems: string[] = [];
    // Order-level values: stores usually fill them on the first row only.
    const first = (f: ImportField) => rs.map((r) => get(r, f)).find((v) => v !== "") ?? "";
    const amount = (f: ImportField, label: string) => {
      const v = parseAmount(first(f));
      if (v === null) return 0;
      if (Number.isNaN(v)) { problems.push(`${label} "${first(f)}" isn't an amount`); return 0; }
      return v;
    };

    const rawDate = first("date");
    const order_date = rawDate ? parseDate(rawDate, opts.dateOrder) : null;
    if (!order_date) problems.push(rawDate ? `Date "${rawDate}" not understood` : "No date");

    const items: ParsedItem[] = [];
    rs.forEach((r) => {
      const name = get(r, "product");
      const sku = get(r, "sku");
      if (!name && !sku) return;
      const qtyRaw = get(r, "quantity");
      const quantity = qtyRaw === "" ? 1 : Number(qtyRaw.replace(/[^0-9.-]/g, ""));
      if (!Number.isInteger(quantity) || quantity < 1) { problems.push(`Quantity "${qtyRaw}" for ${name || sku}`); return; }
      const price = parseAmount(get(r, "price"));
      if (price === null || Number.isNaN(price)) { problems.push(`Price "${get(r, "price")}" for ${name || sku}`); return; }
      items.push({ key: productKey(name, sku), name: name || sku, sku, quantity, unit_price_cents: price });
    });
    if (items.length === 0 && problems.length === 0) problems.push("No items");

    const discount_cents = amount("discount", "Discount");
    const shipping_charged_cents = amount("shipping", "Shipping");
    const tax_cents = amount("tax", "Tax");
    const subtotal = items.reduce((s, i) => s + i.quantity * i.unit_price_cents, 0);
    if (discount_cents > subtotal + shipping_charged_cents) problems.push("Discount is bigger than the order");
    const feesGiven = idx.fees >= 0 && first("fees") !== "";
    const fees_cents = feesGiven ? amount("fees", "Fees") : estimateFee(subtotal - discount_cents + shipping_charged_cents, opts.channel);

    const email = first("email").toLowerCase();
    let { first: fn, last: ln } = splitName(first("name"));
    if (first("first_name") || first("last_name")) { fn = first("first_name"); ln = first("last_name"); }
    const customer = email || fn ? { email, first_name: fn, last_name: ln } : null;
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push(`Email "${email}" looks wrong`);

    orders.push({
      ref,
      order_date,
      status: mapStatus(first("status"), first("status2")),
      discount_cents,
      shipping_charged_cents,
      tax_cents,
      fees_cents,
      fees_estimated: !feesGiven,
      customer,
      items,
      problems,
      duplicate: opts.existingRefs.has(ref.toLowerCase()),
    });
  }
  return orders;
}

/** Finds the catalog product for a file's product: by SKU, exact name, or a name that starts with it (variants). */
export function matchProduct(item: { name: string; sku: string }, catalog: CatalogProduct[]): CatalogProduct | null {
  const sku = item.sku.trim().toLowerCase();
  if (sku) {
    const bySku = catalog.find((p) => p.sku?.toLowerCase() === sku);
    if (bySku) return bySku;
  }
  const name = item.name.trim().toLowerCase();
  if (!name) return null;
  const exact = catalog.find((p) => p.name.toLowerCase() === name);
  if (exact) return exact;
  // "Anime Sunset Tee - M / Black" → "Anime Sunset Tee" (longest matching name wins)
  return catalog
    .filter((p) => name.startsWith(p.name.toLowerCase()) && /^[\s\-–—/(|,:]/.test(name.slice(p.name.length)))
    .sort((a, b) => b.name.length - a.name.length)[0] ?? null;
}

export const IMPORT_MAX_ORDERS = 2000;
