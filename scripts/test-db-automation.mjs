// Tests the database automation (orders → money & stock, restocks, adjustments, customer stats).
// Usage: npm run db:test
// Everything runs in ONE transaction that is ROLLED BACK at the end, so no test data is ever kept.
import pg from "pg";

const client = new pg.Client({
  connectionString: process.env.POSTGRES_URL_NON_POOLING.replace(/[?&]sslmode=[^&]*/g, ""),
  ssl: { rejectUnauthorized: false },
});
await client.connect();
const q = async (sql, params = []) => (await client.query(sql, params)).rows;
const one = async (sql, params) => (await q(sql, params))[0];
let failures = 0;
const check = (label, actual, expected) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failures++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}: ${JSON.stringify(actual)}${ok ? "" : `  (expected ${JSON.stringify(expected)})`}`);
};

try {
  await q("begin");
  const contact = await one("insert into contacts (first_name, email, status) values ('Zz Test', 'zz@test.invalid', 'lead') returning id");
  const pod = await one(`insert into products (name, fulfillment, price_cents, pod_base_cost_cents, pod_shipping_cost_cents)
                         values ('Zz POD Tee', 'pod', 3000, 1200, 500) returning id`);
  const mug = await one(`insert into products (name, fulfillment, price_cents) values ('Zz Mug', 'inhouse', 2000) returning id`);

  // Restock 10 @ $5, then 10 @ $7 → average $6, stock 20, two inventory-purchase entries (not profit).
  await q("select record_restock($1, 10, 500, current_date)", [mug.id]);
  await q("select record_restock($1, 10, 700, current_date)", [mug.id]);
  let m = await one("select stock_qty, unit_cost_cents from products where id = $1", [mug.id]);
  check("restock stock & average cost", [m.stock_qty, m.unit_cost_cents], [20, 600]);
  check("restock ledger total (inventory purchases)",
    (await one("select sum(amount_cents)::int s from ledger_entries where source='restock'")).s, 12000);

  // Order: 2 POD tees @ $30 + 3 mugs @ $20, $5 discount, $8 shipping, $4 tax, $3 fees, status paid.
  const orderId = (await one("select save_order($1) id", [JSON.stringify({
    contact_id: contact.id, order_date: "2026-12-05", status: "paid", discount_cents: 500,
    shipping_charged_cents: 800, tax_cents: 400, fees_cents: 300,
    items: [
      { product_id: pod.id, quantity: 2, unit_price_cents: 3000 },
      { product_id: mug.id, quantity: 3, unit_price_cents: 2000 },
    ],
  })])).id;
  let o = await one("select subtotal_cents, total_cents from orders where id=$1", [orderId]);
  check("order subtotal/total", [o.subtotal_cents, o.total_cents], [12000, 12700]);
  const ledger = async () => (await q(`select c.system_key k, e.amount_cents a, e.gst_cents g from ledger_entries e
      join ledger_categories c on c.id=e.category_id where e.order_id=$1 order by c.system_key`, [orderId]))
      .map((r) => `${r.k}:${r.a}${r.g ? "+gst" + r.g : ""}`);
  // sales = 12700 - 400 tax = 12300 (+gst 400); cogs = 2×1700 + 3×600 = 5200; fees 300
  check("paid → ledger", await ledger(), ["cogs:5200", "fees:300", "sales:12300+gst400"]);
  check("paid → stock untouched", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 20);
  check("paid → lead becomes customer", (await one("select status from contacts where id=$1", [contact.id])).status, "customer");

  await q("select set_order_status($1, 'shipped')", [orderId]);
  check("shipped → stock 17", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 17);
  await q("select set_order_status($1, 'delivered')", [orderId]);
  check("delivered → still 17 (no double deduction)", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 17);

  // Cost changes later must NOT change this order's COGS.
  await q("update products set pod_base_cost_cents = 9999 where id=$1", [pod.id]);
  const items = await q("select id, product_id from order_items where order_id=$1 order by sort_order", [orderId]);
  // Edit: mugs 3 → 5 while delivered.
  await q("select save_order($1)", [JSON.stringify({
    id: orderId, contact_id: contact.id, order_date: "2026-12-05", status: "delivered", discount_cents: 500,
    shipping_charged_cents: 800, tax_cents: 400, fees_cents: 300,
    items: [
      { id: items[0].id, product_id: pod.id, quantity: 2, unit_price_cents: 3000 },
      { id: items[1].id, product_id: mug.id, quantity: 5, unit_price_cents: 2000 },
    ],
  })]);
  check("edit qty 3→5 → stock 15", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 15);
  check("edit keeps frozen POD cost (cogs 2×1700+5×600)", (await ledger())[0], "cogs:6400");

  await q("select set_order_status($1, 'refunded')", [orderId]);
  check("refunded → stock back to 20", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 20);
  check("refunded → only fees remain", await ledger(), ["fees:300"]);

  // Second order → repeat customer; then delete it → stock restored.
  const o2 = (await one("select save_order($1) id", [JSON.stringify({
    contact_id: contact.id, order_date: "2026-12-05", status: "shipped", discount_cents: 0,
    shipping_charged_cents: 0, tax_cents: 0, fees_cents: 0,
    items: [{ product_id: mug.id, quantity: 1, unit_price_cents: 2000 }],
  })])).id;
  await q("select set_order_status($1, 'paid')", [orderId]); // first order back to paid
  check("2 active orders → repeat customer", (await one("select status from contacts where id=$1", [contact.id])).status, "repeat_customer");
  const stats = await one("select order_count, lifetime_spend_cents, average_order_cents from customer_stats where contact_id=$1", [contact.id]);
  check("customer stats", [stats.order_count, stats.lifetime_spend_cents, stats.average_order_cents], [2, 18300, 9150]);
  check("order 2 shipped → stock 19", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 19);
  await q("select delete_order($1)", [o2]);
  check("delete order 2 → stock 20", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 20);
  check("delete order 2 → its ledger gone", (await one("select count(*)::int c from ledger_entries where order_id=$1", [o2])).c, 0);

  // Manual adjustments; POD protections.
  await q("select adjust_stock($1, -2, 'damaged', 'test')", [mug.id]);
  check("damaged −2 → 18", (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty, 18);
  for (const [label, sql] of [
    ["adjust POD refused", ["select adjust_stock($1, 1, 'count_correction')", [pod.id]]],
    ["restock POD refused", ["select record_restock($1, 1, 100, current_date)", [pod.id]]],
    ["adjust with reason 'sale' refused", ["select adjust_stock($1, -1, 'sale')", [mug.id]]],
  ]) {
    await q("savepoint s");
    try { await q(...sql); check(label, "allowed", "refused"); }
    catch { await q("rollback to savepoint s"); check(label, "refused", "refused"); }
  }
  check("POD stock never changes", (await one("select stock_qty from products where id=$1", [pod.id])).stock_qty, 0);

  // ── Phase 4: automatic money entries are protected; manual ones are free to edit ──
  const refused = async (label, sql, params) => {
    await q("savepoint p4");
    try { await q(sql, params); check(label, "allowed", "refused"); }
    catch { await q("rollback to savepoint p4"); check(label, "refused", "refused"); }
  };
  const sales = await one("select id from ledger_categories where system_key='sales'");
  const ads = await one("select id from ledger_categories where name='Ads & marketing'");
  const manual = await one(
    "insert into ledger_entries (entry_date, kind, category_id, amount_cents, source) values (current_date, 'expense', $1, 2500, 'manual') returning id",
    [ads.id]);
  await q("update ledger_entries set amount_cents = 3000 where id=$1", [manual.id]);
  check("manual entry can be edited", (await one("select amount_cents from ledger_entries where id=$1", [manual.id])).amount_cents, 3000);
  await refused("hand-made 'order' entry refused",
    "insert into ledger_entries (entry_date, kind, category_id, amount_cents, source) values (current_date, 'income', $1, 100, 'order')", [sales.id]);
  const auto = await one("select id from ledger_entries where source='restock' limit 1");
  await refused("editing an automatic entry's amount refused", "update ledger_entries set amount_cents = 1 where id=$1", [auto.id]);
  await refused("deleting an automatic entry refused", "delete from ledger_entries where id=$1", [auto.id]);
  const proj = await one("insert into projects (name) values ('Zz project') returning id");
  await q("update ledger_entries set project_id=$1 where id=$2", [proj.id, auto.id]);
  check("automatic entry can be linked to a project", (await one("select project_id from ledger_entries where id=$1", [auto.id])).project_id, proj.id);
  const tempMug = await one("insert into products (name, fulfillment, price_cents) values ('Zz temp', 'inhouse', 100) returning id");
  await q("select record_restock($1, 2, 100, current_date)", [tempMug.id]);
  await q("delete from products where id=$1", [tempMug.id]);
  check("deleting a product removes its restock entries", (await one("select count(*)::int n from restocks where product_id=$1", [tempMug.id])).n, 0);

  // ── Phase 3: tasks, deals, interactions ──
  const task = await one("insert into tasks (title) values ('Zz task') returning id, completed_at");
  check("new task not completed", task.completed_at, null);
  await q("update tasks set status='done' where id=$1", [task.id]);
  check("done → completed_at set", (await one("select completed_at is not null c from tasks where id=$1", [task.id])).c, true);
  await q("update tasks set status='todo' where id=$1", [task.id]);
  check("reopened → completed_at cleared", (await one("select completed_at from tasks where id=$1", [task.id])).completed_at, null);

  const deal = await one("insert into deals (name, stage) values ('Zz deal', 'proposal') returning id, closed_at");
  check("open deal has no close time", deal.closed_at, null);
  await q("update deals set stage='won' where id=$1", [deal.id]);
  check("won → closed_at set", (await one("select closed_at is not null c from deals where id=$1", [deal.id])).c, true);
  await q("update deals set stage='negotiation' where id=$1", [deal.id]);
  check("reopened deal → closed_at cleared", (await one("select closed_at from deals where id=$1", [deal.id])).closed_at, null);

  await q("insert into interactions (deal_id, type, summary) values ($1, 'note', 'zz deal note')", [deal.id]);
  check("interaction on a deal only", (await one("select count(*)::int n from interactions where deal_id=$1", [deal.id])).n, 1);
  await q("savepoint s2");
  try { await q("insert into interactions (type, summary) values ('note', 'orphan')"); check("interaction with no contact or deal refused", "allowed", "refused"); }
  catch { await q("rollback to savepoint s2"); check("interaction with no contact or deal refused", "refused", "refused"); }

  // ── Phase 6: CSV order import and undo ──
  const etsy = (await one("select id from sales_channels where name = 'Etsy'")).id;
  const mugStock = async () => (await one("select stock_qty from products where id=$1", [mug.id])).stock_qty;
  const stockBefore = await mugStock();
  const ordersBefore = (await one("select count(*)::int n from orders")).n;
  const payload = {
    file_name: "zz-test.csv", channel_id: etsy, create_contacts: true, mapping: { ref: "Order ID" },
    new_products: [{ key: "p1", name: "Zz Imported Hoodie", sku: "", fulfillment: "pod", price_cents: 5000, cost_cents: 2000 }],
    orders: [
      { ref: "ZZ-9001", order_date: "2026-12-01", status: "shipped", discount_cents: 0, shipping_charged_cents: 500, tax_cents: 0, fees_cents: 200,
        customer: { email: "ZZ@test.invalid", first_name: "Zz", last_name: "" },
        items: [{ product_id: mug.id, description: "Zz Mug", quantity: 2, unit_price_cents: 2000 }] },
      { ref: "ZZ-9002", order_date: "2026-12-02", status: "paid", discount_cents: 0, shipping_charged_cents: 0, tax_cents: 0, fees_cents: 0,
        customer: { email: "zz-new@test.invalid", first_name: "Zz New", last_name: "Buyer" },
        items: [{ product_key: "p1", description: "Zz Imported Hoodie", quantity: 1, unit_price_cents: 5000 }] },
    ],
  };
  const res = await one("select import_orders($1) r", [JSON.stringify(payload)]);
  check("import → 2 orders, 1 new contact, 1 new product",
    [res.r.imported, res.r.skipped, res.r.contacts_created, res.r.products_created], [2, 0, 1, 1]);
  check("import matched existing customer by email (case-insensitive)",
    (await one("select c.email from orders o join contacts c on c.id=o.contact_id where o.external_ref='ZZ-9001'")).email, "zz@test.invalid");
  check("imported shipped order took stock", await mugStock(), stockBefore - 2);
  check("imported POD order COGS from new product cost",
    (await one("select i.unit_cost_cents from orders o join order_items i on i.order_id=o.id where o.external_ref='ZZ-9002'")).unit_cost_cents, 2000);
  check("imported order has income entry",
    (await one("select count(*)::int n from ledger_entries e join orders o on o.id=e.order_id where o.external_ref='ZZ-9002' and e.kind='income'")).n, 1);
  const again = await one("select import_orders($1) r", [JSON.stringify({ ...payload, new_products: [], orders: payload.orders.map((o) => ({ ...o, items: [{ product_id: mug.id, description: "x", quantity: 1, unit_price_cents: 1 }] })) })]);
  check("same file again → both skipped, no import recorded", [again.r.imported, again.r.skipped, again.r.import_id], [0, 2, null]);
  check("mapping remembered on the channel", (await one("select import_mapping from sales_channels where id=$1", [etsy])).import_mapping, { ref: "Order ID" });
  const undone = await one("select undo_import($1) r", [res.r.import_id]);
  check("undo → 2 orders, 1 contact, 1 product removed", [undone.r.orders, undone.r.contacts, undone.r.products], [2, 1, 1]);
  check("undo → stock back", await mugStock(), stockBefore);
  check("undo → order count back", (await one("select count(*)::int n from orders")).n, ordersBefore);
  check("undo → existing customer kept", (await one("select count(*)::int n from contacts where email='zz@test.invalid'")).n, 1);
} catch (e) {
  failures++;
  console.log("CRASH ", e.message, e.where ?? "");
} finally {
  await q("rollback");
  // Order numbers aren't rolled back (database counters never are). If there are no real orders yet,
  // reset the counter so the first real order is still #1001; otherwise the test just leaves a harmless gap.
  if ((await one("select count(*)::int n from orders")).n === 0) {
    await q("alter table public.orders alter column order_number restart with 1001");
  }
  await client.end();
  console.log(failures ? `\n${failures} FAILURE(S)` : "\nALL PASSED (test data rolled back)");
}
