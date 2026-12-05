import "server-only";
import { getProfiles } from "@/lib/auth";
import { getDefaultChannel, isLowStock, listProducts, productMargin, productUnitCost } from "@/lib/data/catalog";
import { listEntries, listLedgerCategories } from "@/lib/data/money";
import { addDaysISO, todayISO } from "@/lib/dates";
import { monthLabel, monthOf } from "@/lib/months";
import { monthsIn, type ReportRange } from "@/lib/report-range";
import { pct, type ReportTable, type Row } from "@/lib/report-table";
import { createClient } from "@/lib/supabase/server";
import {
  ACTIVE_ORDER_STATUSES,
  DEAL_STAGES,
  DEAL_STAGE_LABELS,
  FULFILLMENT_LABELS,
  INTERACTION_TYPES,
  INTERACTION_TYPE_LABELS,
  OPEN_DEAL_STAGES,
  type DealStage,
} from "@/lib/types";

export const REPORT_TABS = [
  { id: "sales", label: "Sales & profit", usesUser: true, userNote: "orders entered by" },
  { id: "products", label: "Product margins", usesUser: false },
  { id: "customers", label: "Customers", usesUser: true, userNote: "contact owner" },
  { id: "pipeline", label: "Pipeline", usesUser: true, userNote: "deal owner" },
  { id: "activity", label: "Activity", usesUser: true, userNote: "person" },
  { id: "money", label: "Income & budget", usesUser: true, userNote: "entries entered by" },
  { id: "inventory", label: "Inventory value", usesUser: false },
  { id: "gst", label: "GST", usesUser: false },
] as const;
export type ReportTab = (typeof REPORT_TABS)[number]["id"];

export type ReportInput = { range: ReportRange; userId?: string };

const nameOf = (c: { first_name: string; last_name: string | null } | null) =>
  c ? [c.first_name, c.last_name].filter(Boolean).join(" ") : "No customer";

// ─── Sales ───────────────────────────────────────────────────

type SaleOrder = {
  id: string;
  order_number: number;
  order_date: string;
  contact_id: string | null;
  subtotal_cents: number;
  discount_cents: number;
  shipping_charged_cents: number;
  tax_cents: number;
  fees_cents: number;
  total_cents: number;
  created_by: string | null;
  channel: { id: string; name: string } | null;
  contact: { id: string; first_name: string; last_name: string | null; owner_id: string | null } | null;
  items: { product_id: string | null; description: string; quantity: number; unit_price_cents: number; unit_cost_cents: number }[];
};

/** Orders that count as sales (not cancelled/refunded) dated within the range. */
async function salesOrders({ range }: ReportInput): Promise<SaleOrder[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("orders")
    .select(
      "id, order_number, order_date, contact_id, subtotal_cents, discount_cents, shipping_charged_cents, tax_cents, fees_cents, total_cents, created_by, channel:sales_channels(id, name), contact:contacts(id, first_name, last_name, owner_id), items:order_items(product_id, description, quantity, unit_price_cents, unit_cost_cents)",
    )
    .in("status", ACTIVE_ORDER_STATUSES)
    .gte("order_date", range.from)
    .lt("order_date", range.to)
    .limit(20000);
  if (error) throw new Error(error.message);
  return (data ?? []) as unknown as SaleOrder[];
}

type Agg = { orders: number; units: number; revenue: number; cogs: number; fees: number; profit: number };
const emptyAgg = (): Agg => ({ orders: 0, units: 0, revenue: 0, cogs: 0, fees: 0, profit: 0 });

/** Revenue/COGS/fees/profit for a whole order (revenue excludes tax, includes shipping charged). */
function orderNumbers(o: SaleOrder) {
  const cogs = o.items.reduce((s, i) => s + i.quantity * i.unit_cost_cents, 0);
  const units = o.items.reduce((s, i) => s + i.quantity, 0);
  const revenue = o.total_cents - o.tax_cents;
  return { units, revenue, cogs, fees: o.fees_cents, profit: revenue - cogs - o.fees_cents };
}

/**
 * Per product line. Discounts and fees are shared across an order's lines in proportion to line value;
 * shipping charged stays at order level. So: product profits + shipping charged = order profit.
 */
function lineNumbers(o: SaleOrder) {
  return o.items.map((i) => {
    const line = i.quantity * i.unit_price_cents;
    const share = o.subtotal_cents ? line / o.subtotal_cents : 0;
    const revenue = line - o.discount_cents * share;
    const fees = o.fees_cents * share;
    const cogs = i.quantity * i.unit_cost_cents;
    return { item: i, units: i.quantity, revenue, cogs, fees, profit: revenue - cogs - fees };
  });
}

const salesColumns = (first: { key: string; label: string }) => [
  { key: first.key, label: first.label, type: "text" as const },
  { key: "orders", label: "Orders", type: "int" as const },
  { key: "units", label: "Units", type: "int" as const },
  { key: "revenue", label: "Revenue", type: "money" as const },
  { key: "cogs", label: "Cost of goods", type: "money" as const },
  { key: "fees", label: "Fees", type: "money" as const },
  { key: "profit", label: "Net profit", type: "money" as const },
  { key: "margin", label: "Margin", type: "pct" as const },
];

function aggRow(label: string, key: string, a: Agg): Row {
  const r = (n: number) => Math.round(n);
  return { [key]: label, orders: a.orders, units: a.units, revenue: r(a.revenue), cogs: r(a.cogs), fees: r(a.fees), profit: r(a.profit), margin: pct(a.profit, a.revenue) };
}

export async function salesReport(input: ReportInput): Promise<ReportTable[]> {
  let orders = await salesOrders(input);
  if (input.userId) orders = orders.filter((o) => o.created_by === input.userId);

  const total = emptyAgg();
  let shipping = 0, discounts = 0, tax = 0;
  const byMonth = new Map<string, Agg>(monthsIn(input.range).map((m) => [m, emptyAgg()]));
  const byChannel = new Map<string, Agg>();
  const byProduct = new Map<string, Agg & { name: string; productId: string | null }>();

  for (const o of orders) {
    const n = orderNumbers(o);
    const channelName = o.channel?.name ?? "No channel";
    if (!byChannel.has(channelName)) byChannel.set(channelName, emptyAgg());
    for (const agg of [total, byMonth.get(monthOf(o.order_date)), byChannel.get(channelName)]) {
      if (!agg) continue;
      agg.orders += 1; agg.units += n.units; agg.revenue += n.revenue; agg.cogs += n.cogs; agg.fees += n.fees; agg.profit += n.profit;
    }
    shipping += o.shipping_charged_cents; discounts += o.discount_cents; tax += o.tax_cents;
    for (const l of lineNumbers(o)) {
      const key = l.item.product_id ?? `custom:${l.item.description}`;
      const p = byProduct.get(key) ?? { ...emptyAgg(), name: l.item.description, productId: l.item.product_id };
      p.orders += 1; p.units += l.units; p.revenue += l.revenue; p.cogs += l.cogs; p.fees += l.fees; p.profit += l.profit;
      byProduct.set(key, p);
    }
  }

  const productRows = [...byProduct.values()].sort((a, b) => b.revenue - a.revenue);
  return [
    {
      id: "sales-summary",
      title: "Summary",
      description: "Orders that weren't cancelled or refunded. Revenue excludes tax and includes shipping charged.",
      columns: [
        { key: "orders", label: "Orders", type: "int" },
        { key: "units", label: "Units", type: "int" },
        { key: "revenue", label: "Revenue", type: "money" },
        { key: "shipping", label: "of which shipping", type: "money" },
        { key: "discounts", label: "Discounts given", type: "money" },
        { key: "cogs", label: "Cost of goods", type: "money" },
        { key: "fees", label: "Fees paid", type: "money" },
        { key: "profit", label: "Net profit", type: "money" },
        { key: "margin", label: "Margin", type: "pct" },
        { key: "aov", label: "Average order", type: "money" },
        { key: "tax", label: "Tax collected", type: "money" },
      ],
      rows: [{
        orders: total.orders, units: total.units, revenue: total.revenue, shipping, discounts, cogs: total.cogs, fees: total.fees,
        profit: total.profit, margin: pct(total.profit, total.revenue), aov: total.orders ? Math.round(total.revenue / total.orders) : null, tax,
      }],
    },
    {
      id: "sales-by-month",
      title: "By month",
      columns: salesColumns({ key: "month", label: "Month" }),
      rows: [...byMonth.entries()].map(([m, a]) => aggRow(monthLabel(m), "month", a)),
      totals: aggRow("Total", "month", total),
    },
    {
      id: "sales-by-channel",
      title: "By channel",
      columns: salesColumns({ key: "channel", label: "Channel" }),
      rows: [...byChannel.entries()].sort((a, b) => b[1].revenue - a[1].revenue).map(([c, a]) => aggRow(c, "channel", a)),
      totals: aggRow("Total", "channel", total),
    },
    {
      id: "sales-by-product",
      title: "By product",
      description: "Discounts and fees are shared across each order's items by value. Shipping charged isn't assigned to products, so these add up to the total minus shipping.",
      columns: salesColumns({ key: "product", label: "Product" }).map((c) => (c.key === "orders" ? { ...c, label: "Orders with it" } : c)),
      rows: productRows.map((p) => ({ ...aggRow(p.name, "product", p), _productId: p.productId })),
      links: { product: (r) => (r._productId ? `/products/${r._productId}` : null) },
    },
  ];
}

// ─── Product margins ─────────────────────────────────────────

export async function productsReport(input: ReportInput): Promise<ReportTable[]> {
  const [products, channel, orders] = await Promise.all([listProducts({ active: "all" }), getDefaultChannel(), salesOrders(input)]);
  const sold = new Map<string, { units: number; revenue: number; profit: number }>();
  for (const o of orders) for (const l of lineNumbers(o)) {
    if (!l.item.product_id) continue;
    const s = sold.get(l.item.product_id) ?? { units: 0, revenue: 0, profit: 0 };
    s.units += l.units; s.revenue += l.revenue; s.profit += l.profit;
    sold.set(l.item.product_id, s);
  }
  return [{
    id: "product-margins",
    title: "Margin by product",
    description: `“Planned” uses today's price and costs with ${channel?.name ?? "default channel"} fees. “Actual” uses what was really charged and paid in the period.`,
    columns: [
      { key: "product", label: "Product", type: "text" },
      { key: "type", label: "Type", type: "text" },
      { key: "active", label: "Active", type: "text" },
      { key: "price", label: "Price", type: "money" },
      { key: "cost", label: "Cost per unit", type: "money" },
      { key: "fees", label: "Est. fees", type: "money" },
      { key: "margin", label: "Planned profit per unit", type: "money" },
      { key: "marginPct", label: "Planned margin", type: "pct" },
      { key: "units", label: "Units sold", type: "int" },
      { key: "actualProfit", label: "Actual profit", type: "money" },
      { key: "actualPct", label: "Actual margin", type: "pct" },
    ],
    rows: products
      .map((p) => {
        const m = productMargin(p, channel);
        const s = sold.get(p.id);
        return {
          product: p.name, type: FULFILLMENT_LABELS[p.fulfillment], active: p.active ? "Yes" : "No",
          price: p.price_cents, cost: productUnitCost(p), fees: m.fees, margin: m.margin, marginPct: pct(m.margin, p.price_cents),
          units: s?.units ?? 0, actualProfit: s ? Math.round(s.profit) : null, actualPct: s ? pct(s.profit, s.revenue) : null, _id: p.id,
        } as Row;
      })
      .sort((a, b) => Number(b.units) - Number(a.units) || String(a.product).localeCompare(String(b.product))),
    links: { product: (r) => `/products/${r._id}` },
  }];
}

// ─── Customers ───────────────────────────────────────────────

export async function customersReport(input: ReportInput): Promise<ReportTable[]> {
  const supabase = await createClient();
  let orders = await salesOrders(input);
  if (input.userId) orders = orders.filter((o) => o.contact?.owner_id === input.userId);
  const ids = [...new Set(orders.map((o) => o.contact_id).filter(Boolean))] as string[];
  const { data: stats } = ids.length
    ? await supabase.from("customer_stats").select("contact_id, order_count, last_order_date").in("contact_id", ids)
    : { data: [] as { contact_id: string; order_count: number; last_order_date: string }[] };
  const lifetime = new Map((stats ?? []).map((s) => [s.contact_id, s]));

  const per = new Map<string, { name: string; orders: number; revenue: number }>();
  for (const o of orders) {
    if (!o.contact_id) continue;
    const c = per.get(o.contact_id) ?? { name: nameOf(o.contact), orders: 0, revenue: 0 };
    c.orders += 1;
    c.revenue += o.total_cents - o.tax_cents;
    per.set(o.contact_id, c);
  }
  const repeat = ids.filter((id) => (lifetime.get(id)?.order_count ?? 0) >= 2).length;
  const walkIns = orders.filter((o) => !o.contact_id).length;

  return [
    {
      id: "customer-summary",
      title: "Summary",
      description: "A repeat customer has 2 or more orders ever (not counting cancelled or refunded ones).",
      columns: [
        { key: "customers", label: "Customers who ordered", type: "int" },
        { key: "repeat", label: "Repeat customers", type: "int" },
        { key: "rate", label: "Repeat-customer rate", type: "pct" },
        { key: "walkIns", label: "Orders without a customer", type: "int" },
      ],
      rows: [{ customers: ids.length, repeat, rate: pct(repeat, ids.length), walkIns }],
    },
    {
      id: "top-customers",
      title: "Top customers",
      columns: [
        { key: "customer", label: "Customer", type: "text" },
        { key: "orders", label: "Orders", type: "int" },
        { key: "revenue", label: "Spent", type: "money" },
        { key: "aov", label: "Average order", type: "money" },
        { key: "lifetime", label: "Orders ever", type: "int" },
        { key: "last", label: "Last order", type: "date" },
        { key: "repeat", label: "Repeat", type: "text" },
      ],
      rows: [...per.entries()]
        .sort((a, b) => b[1].revenue - a[1].revenue)
        .map(([id, c]) => ({
          customer: c.name, orders: c.orders, revenue: c.revenue, aov: Math.round(c.revenue / c.orders),
          lifetime: lifetime.get(id)?.order_count ?? c.orders, last: lifetime.get(id)?.last_order_date ?? null,
          repeat: (lifetime.get(id)?.order_count ?? 0) >= 2 ? "Yes" : "No", _id: id,
        })),
      links: { customer: (r) => `/contacts/${r._id}` },
    },
  ];
}

// ─── Pipeline ────────────────────────────────────────────────

export async function pipelineReport(input: ReportInput): Promise<ReportTable[]> {
  const supabase = await createClient();
  let req = supabase.from("deals").select("id, name, stage, value_cents, owner_id, closed_at, created_at, contact:contacts(first_name, last_name)").limit(5000);
  if (input.userId) req = req.eq("owner_id", input.userId);
  const [{ data: deals, error }, people] = await Promise.all([req, getProfiles()]);
  if (error) throw new Error(error.message);
  type D = { id: string; name: string; stage: DealStage; value_cents: number; owner_id: string | null; closed_at: string | null; created_at: string; contact: { first_name: string; last_name: string | null } | null };
  const all = (deals ?? []) as unknown as D[];
  const fromTs = `${input.range.from}T00:00:00`;
  const toTs = `${input.range.to}T00:00:00`;
  const inRange = (ts: string | null) => !!ts && ts.slice(0, 19) >= fromTs && ts.slice(0, 19) < toTs;

  const open = all.filter((d) => OPEN_DEAL_STAGES.includes(d.stage));
  const closed = all.filter((d) => (d.stage === "won" || d.stage === "lost") && inRange(d.closed_at));
  const won = closed.filter((d) => d.stage === "won");
  const lost = closed.filter((d) => d.stage === "lost");
  const created = all.filter((d) => inRange(d.created_at));
  const sum = (list: D[]) => list.reduce((s, d) => s + d.value_cents, 0);
  const owner = (id: string | null) => people.find((p) => p.id === id)?.display_name ?? "—";

  return [
    {
      id: "pipeline-summary",
      title: "Summary",
      description: "Open = right now. Won/lost = closed during the period. Win rate = won ÷ (won + lost).",
      columns: [
        { key: "open", label: "Open deals", type: "int" },
        { key: "openValue", label: "Open value", type: "money" },
        { key: "created", label: "New deals in period", type: "int" },
        { key: "won", label: "Won", type: "int" },
        { key: "wonValue", label: "Won value", type: "money" },
        { key: "lost", label: "Lost", type: "int" },
        { key: "lostValue", label: "Lost value", type: "money" },
        { key: "rate", label: "Win rate", type: "pct" },
      ],
      rows: [{ open: open.length, openValue: sum(open), created: created.length, won: won.length, wonValue: sum(won), lost: lost.length, lostValue: sum(lost), rate: pct(won.length, won.length + lost.length) }],
    },
    {
      id: "pipeline-by-stage",
      title: "By stage",
      columns: [
        { key: "stage", label: "Stage", type: "text" },
        { key: "deals", label: "Deals", type: "int" },
        { key: "value", label: "Value", type: "money" },
      ],
      rows: DEAL_STAGES.map((s) => {
        const list = s === "won" ? won : s === "lost" ? lost : open.filter((d) => d.stage === s);
        return { stage: s === "won" || s === "lost" ? `${DEAL_STAGE_LABELS[s]} (in period)` : DEAL_STAGE_LABELS[s], deals: list.length, value: sum(list) };
      }),
    },
    {
      id: "closed-deals",
      title: "Deals closed in the period",
      columns: [
        { key: "deal", label: "Deal", type: "text" },
        { key: "contact", label: "Contact", type: "text" },
        { key: "result", label: "Result", type: "text" },
        { key: "value", label: "Value", type: "money" },
        { key: "closed", label: "Closed", type: "date" },
        { key: "owner", label: "Owner", type: "text" },
      ],
      rows: closed
        .sort((a, b) => (b.closed_at ?? "").localeCompare(a.closed_at ?? ""))
        .map((d) => ({ deal: d.name, contact: d.contact ? nameOf(d.contact) : "—", result: DEAL_STAGE_LABELS[d.stage], value: d.value_cents, closed: d.closed_at!.slice(0, 10), owner: owner(d.owner_id), _id: d.id })),
      links: { deal: (r) => `/deals/${r._id}` },
    },
  ];
}

// ─── Activity ────────────────────────────────────────────────

export async function activityReport(input: ReportInput): Promise<ReportTable[]> {
  const supabase = await createClient();
  const from = `${input.range.from}T00:00:00`;
  const to = `${input.range.to}T00:00:00`;
  const today = todayISO();
  const [people, { data: interactions }, { data: completed }, { data: open }] = await Promise.all([
    getProfiles(),
    supabase.from("interactions").select("type, created_by").gte("occurred_at", from).lt("occurred_at", to).limit(50000),
    supabase.from("tasks").select("assignee_id").eq("status", "done").gte("completed_at", from).lt("completed_at", to).limit(50000),
    supabase.from("tasks").select("assignee_id, due_date").neq("status", "done").limit(50000),
  ]);
  const shown = input.userId ? people.filter((p) => p.id === input.userId) : people;
  const who = (id: string | null) => (id ? id : "none");

  const interactionRows: Row[] = shown.map((p) => {
    const mine = (interactions ?? []).filter((i) => i.created_by === p.id);
    const row: Row = { person: p.display_name, total: mine.length };
    for (const t of INTERACTION_TYPES) row[t] = mine.filter((i) => i.type === t).length;
    return row;
  });
  const taskRows: Row[] = [...shown.map((p) => ({ id: p.id, name: p.display_name })), ...(input.userId ? [] : [{ id: "none", name: "Unassigned" }])].map((p) => {
    const mineOpen = (open ?? []).filter((t) => who(t.assignee_id) === p.id);
    return {
      person: p.name,
      completed: (completed ?? []).filter((t) => who(t.assignee_id) === p.id).length,
      open: mineOpen.length,
      overdue: mineOpen.filter((t) => t.due_date && t.due_date < today).length,
    };
  });

  return [
    {
      id: "interactions-by-person",
      title: "Interactions logged",
      columns: [
        { key: "person", label: "Person", type: "text" },
        ...INTERACTION_TYPES.map((t) => ({ key: t, label: `${INTERACTION_TYPE_LABELS[t]}s`, type: "int" as const })),
        { key: "total", label: "Total", type: "int" },
      ],
      rows: interactionRows,
    },
    {
      id: "tasks-by-person",
      title: "Tasks",
      description: "Completed = finished during the period. Open and overdue = right now.",
      columns: [
        { key: "person", label: "Assigned to", type: "text" },
        { key: "completed", label: "Completed", type: "int" },
        { key: "open", label: "Open now", type: "int" },
        { key: "overdue", label: "Overdue now", type: "int" },
      ],
      rows: taskRows,
    },
  ];
}

// ─── Income, expenses and budget ─────────────────────────────

export async function moneyReport(input: ReportInput): Promise<ReportTable[]> {
  const supabase = await createClient();
  let entries = await listEntries({ from: input.range.from, to: input.range.to }, 50000);
  if (input.userId) entries = entries.filter((e) => e.created_by === input.userId);
  const months = monthsIn(input.range);
  const [categories, { data: budgets }] = await Promise.all([
    listLedgerCategories(),
    supabase.from("budgets").select("month, category_id, planned_cents").gte("month", `${months[0]}-01`).lte("month", `${months[months.length - 1]}-01`),
  ]);

  const monthRows = months.map((m) => {
    const list = entries.filter((e) => monthOf(e.entry_date) === m);
    const income = list.filter((e) => e.kind === "income" && e.category?.affects_profit !== false).reduce((s, e) => s + e.amount_cents, 0);
    const expenses = list.filter((e) => e.kind === "expense" && e.category?.affects_profit !== false).reduce((s, e) => s + e.amount_cents, 0);
    const inventory = list.filter((e) => e.category?.affects_profit === false).reduce((s, e) => s + e.amount_cents, 0);
    return { month: monthLabel(m), income, expenses, profit: income - expenses, inventory };
  });
  const sumKey = (k: "income" | "expenses" | "profit" | "inventory") => monthRows.reduce((s, r) => s + r[k], 0);

  const byCat = categories
    .map((c) => ({ c, amount: entries.filter((e) => e.category_id === c.id).reduce((s, e) => s + e.amount_cents, 0) }))
    .filter((x) => x.amount > 0)
    .sort((a, b) => (a.c.kind === b.c.kind ? b.amount - a.amount : a.c.kind === "income" ? -1 : 1));

  const budgetRows: Row[] = [];
  for (const m of months) {
    for (const c of categories) {
      const planned = (budgets ?? []).find((b) => b.month === `${m}-01` && b.category_id === c.id)?.planned_cents ?? null;
      const actual = entries.filter((e) => e.category_id === c.id && monthOf(e.entry_date) === m).reduce((s, e) => s + e.amount_cents, 0);
      if (planned === null && actual === 0) continue;
      const diff = planned === null ? null : c.kind === "expense" ? planned - actual : actual - planned;
      budgetRows.push({ month: monthLabel(m), kind: c.kind === "income" ? "Income" : "Expense", category: c.name, planned, actual, difference: diff });
    }
  }

  return [
    {
      id: "money-by-month",
      title: "Income, expenses and profit by month",
      description: "Includes order income, cost of goods, fees and everything entered by hand. Inventory purchases are cash spent, not counted against profit.",
      columns: [
        { key: "month", label: "Month", type: "text" },
        { key: "income", label: "Income", type: "money" },
        { key: "expenses", label: "Expenses", type: "money" },
        { key: "profit", label: "Net profit", type: "money" },
        { key: "inventory", label: "Inventory purchases", type: "money" },
      ],
      rows: monthRows,
      totals: { month: "Total", income: sumKey("income"), expenses: sumKey("expenses"), profit: sumKey("profit"), inventory: sumKey("inventory") },
    },
    {
      id: "money-by-category",
      title: "By category",
      columns: [
        { key: "kind", label: "Type", type: "text" },
        { key: "category", label: "Category", type: "text" },
        { key: "amount", label: "Amount", type: "money" },
        { key: "profit", label: "Counts toward profit", type: "text" },
      ],
      rows: byCat.map(({ c, amount }) => ({ kind: c.kind === "income" ? "Income" : "Expense", category: c.name, amount, profit: c.affects_profit ? "Yes" : "No" })),
    },
    {
      id: "budget-vs-actual",
      title: "Budget vs actual",
      description: "Difference: positive = better than plan (spent less, or earned more).",
      columns: [
        { key: "month", label: "Month", type: "text" },
        { key: "kind", label: "Type", type: "text" },
        { key: "category", label: "Category", type: "text" },
        { key: "planned", label: "Planned", type: "money" },
        { key: "actual", label: "Actual", type: "money" },
        { key: "difference", label: "Difference", type: "money" },
      ],
      rows: budgetRows,
    },
  ];
}

// ─── Inventory valuation ─────────────────────────────────────

export async function inventoryReport(): Promise<ReportTable[]> {
  const products = await listProducts({ fulfillment: "inhouse", active: "all" });
  const rows = products.map((p) => ({
    product: p.name, sku: p.sku, stock: p.stock_qty, cost: p.unit_cost_cents, value: Math.max(p.stock_qty, 0) * (p.unit_cost_cents ?? 0),
    low: isLowStock(p) ? "Yes" : "No", _id: p.id,
  }));
  return [{
    id: "inventory-valuation",
    title: "Inventory valuation (in-house products, right now)",
    description: "Value = units in stock × average unit cost. Print-on-demand products hold no stock.",
    columns: [
      { key: "product", label: "Product", type: "text" },
      { key: "sku", label: "SKU", type: "text" },
      { key: "stock", label: "In stock", type: "int" },
      { key: "cost", label: "Unit cost", type: "money" },
      { key: "value", label: "Value", type: "money" },
      { key: "low", label: "Low stock", type: "text" },
    ],
    rows: rows.sort((a, b) => b.value - a.value),
    totals: { product: "Total", stock: rows.reduce((s, r) => s + Math.max(Number(r.stock), 0), 0), value: rows.reduce((s, r) => s + r.value, 0) },
    links: { product: (r) => `/products/${r._id}` },
  }];
}

// ─── GST ─────────────────────────────────────────────────────

export async function gstReport(input: ReportInput): Promise<ReportTable[]> {
  const entries = await listEntries({ from: input.range.from, to: input.range.to }, 50000);
  const rows = monthsIn(input.range).map((m) => {
    const list = entries.filter((e) => monthOf(e.entry_date) === m);
    const collected = list.filter((e) => e.kind === "income").reduce((s, e) => s + e.gst_cents, 0);
    const paid = list.filter((e) => e.kind === "expense").reduce((s, e) => s + e.gst_cents, 0);
    return { month: monthLabel(m), collected, paid, net: collected - paid };
  });
  const sum = (k: "collected" | "paid" | "net") => rows.reduce((s, r) => s + r[k], 0);
  return [{
    id: "gst-by-month",
    title: "GST/HST collected vs paid",
    description: "Collected = tax on orders and income entries. Paid = GST on expenses (input tax credits). Net = what you'd owe (positive) or get back (negative). A guide only; confirm with your accountant.",
    columns: [
      { key: "month", label: "Month", type: "text" },
      { key: "collected", label: "Collected", type: "money" },
      { key: "paid", label: "Paid", type: "money" },
      { key: "net", label: "Net owing", type: "money" },
    ],
    rows,
    totals: { month: "Total", collected: sum("collected"), paid: sum("paid"), net: sum("net") },
  }];
}

export async function buildReport(tab: ReportTab, input: ReportInput): Promise<ReportTable[]> {
  switch (tab) {
    case "sales": return salesReport(input);
    case "products": return productsReport(input);
    case "customers": return customersReport(input);
    case "pipeline": return pipelineReport(input);
    case "activity": return activityReport(input);
    case "money": return moneyReport(input);
    case "inventory": return inventoryReport();
    case "gst": return gstReport(input);
  }
}

export const endOfRange = (to: string) => addDaysISO(to, -1);
