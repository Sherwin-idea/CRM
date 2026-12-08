"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { AlertTriangleIcon, CheckCircle2Icon, DownloadIcon, FileUpIcon } from "lucide-react";
import { toast } from "sonner";
import { importOrders, type ImportResult } from "@/app/(app)/orders/import/actions";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/ui/native-select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatMoney, parseMoney } from "@/lib/money";
import {
  IMPORT_FIELDS,
  IMPORT_MAX_ORDERS,
  buildOrders,
  decodeFile,
  detectDateOrder,
  guessMapping,
  mappingProblems,
  matchProduct,
  parseCsv,
  type ColumnMapping,
  type DateOrder,
  type ImportField,
  type ParsedOrder,
} from "@/lib/order-import";
import { ORDER_STATUS_LABELS, type Fulfillment } from "@/lib/types";
import { cn } from "@/lib/utils";

type Channel = { id: string; name: string; fee_percent: number; fee_fixed_cents: number; active: boolean };
type CatalogItem = { id: string; name: string; sku: string | null; price_cents: number; fulfillment: Fulfillment };
type Decision =
  | { mode: "existing"; productId: string }
  | { mode: "new"; name: string; fulfillment: Fulfillment; cost: string }
  | { mode: "none" };

type Outcome = "new" | "duplicate" | "problem" | "unpaid";
const outcomeOf = (o: ParsedOrder): Outcome =>
  o.duplicate ? "duplicate" : o.problems.length ? "problem" : o.status === "unpaid" ? "unpaid" : "new";
const OUTCOME_LABEL: Record<Outcome, string> = {
  new: "Will import",
  duplicate: "Already imported",
  problem: "Needs attention",
  unpaid: "Not paid yet",
};

export function ImportWizard({
  channels,
  products,
  existingRefs,
  contactEmails,
  contactNames,
  savedMappings,
}: {
  channels: Channel[];
  products: CatalogItem[];
  existingRefs: Record<string, string[]>;
  contactEmails: string[];
  contactNames: string[];
  savedMappings: Record<string, ColumnMapping>;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [channelId, setChannelId] = useState("");
  const [file, setFile] = useState<{ name: string; headers: string[]; rows: string[][] } | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({});
  const [dateChoice, setDateChoice] = useState<DateOrder>("mdy");
  const [createContacts, setCreateContacts] = useState(true);
  const [decisions, setDecisions] = useState<Record<string, Decision>>({});
  const [result, setResult] = useState<Extract<ImportResult, { ok: true }> | null>(null);
  const [error, setError] = useState<string | null>(null);

  const channel = channels.find((c) => c.id === channelId) ?? null;
  const emails = useMemo(() => new Set(contactEmails.map((e) => e.toLowerCase())), [contactEmails]);
  const nameCounts = useMemo(() => {
    const m = new Map<string, number>();
    for (const n of contactNames) m.set(n, (m.get(n) ?? 0) + 1);
    return m;
  }, [contactNames]);
  // Same rule as the database: email first; with no email, an exact name that only one contact has.
  const isKnown = (c: ParsedOrder["customer"]) =>
    !!c && (c.email ? emails.has(c.email) : nameCounts.get(`${c.first_name}|${c.last_name}`.toLowerCase()) === 1);

  async function onFile(f: File | undefined) {
    setResult(null);
    setError(null);
    if (!f) return;
    if (f.size > 5 * 1024 * 1024) return setError("That file is over 5 MB. Export a shorter date range and try again.");
    const { headers, rows } = parseCsv(decodeFile(await f.arrayBuffer()));
    if (headers.length < 2 || rows.length === 0) return setError("That doesn't look like a CSV file with orders in it.");
    setFile({ name: f.name, headers, rows });
    setMapping(guessMapping(headers, channelId ? savedMappings[channelId] : null));
    setDecisions({});
  }

  function onChannel(id: string) {
    setChannelId(id);
    // A channel's remembered columns win over guesses, if this file has them.
    if (file && savedMappings[id]) setMapping(guessMapping(file.headers, savedMappings[id]));
  }

  // Dates: detect day/month order from the file; ask only when it can't be told.
  const dateDetect = useMemo(() => {
    if (!file || !mapping.date) return "none" as const;
    const i = file.headers.indexOf(mapping.date);
    return detectDateOrder(file.rows.map((r) => r[i] ?? ""));
  }, [file, mapping.date]);
  const dateOrder: DateOrder = dateDetect === "dmy" || dateDetect === "mdy" ? dateDetect : dateChoice;

  const mapProblems = mappingProblems(mapping);
  const orders = useMemo(() => {
    if (!file || mapProblems.length) return [];
    const refs = new Set(existingRefs[channelId] ?? []);
    return buildOrders(file.rows, file.headers, mapping, { dateOrder, channel, existingRefs: refs });
  }, [file, mapping, dateOrder, channel, channelId, existingRefs, mapProblems.length]);

  const toImport = orders.filter((o) => outcomeOf(o) === "new");
  const counts = { new: 0, duplicate: 0, problem: 0, unpaid: 0 } as Record<Outcome, number>;
  for (const o of orders) counts[outcomeOf(o)]++;

  // Products in the orders that will be imported, with what to do for each.
  const fileProducts = useMemo(() => {
    const map = new Map<string, { key: string; name: string; sku: string; price: number; units: number }>();
    for (const o of toImport) for (const i of o.items) {
      const p = map.get(i.key) ?? { key: i.key, name: i.name, sku: i.sku, price: i.unit_price_cents, units: 0 };
      p.units += i.quantity;
      map.set(i.key, p);
    }
    return [...map.values()];
  }, [toImport]);
  const decisionFor = (p: { key: string; name: string; sku: string }): Decision => {
    if (decisions[p.key]) return decisions[p.key];
    const match = matchProduct(p, products);
    return match ? { mode: "existing", productId: match.id } : { mode: "new", name: p.name, fulfillment: "pod", cost: "" };
  };
  const unmatched = fileProducts.filter((p) => !matchProduct(p, products));

  function doImport() {
    setError(null);
    if (!channelId) return setError("Pick the sales channel these orders came from.");
    if (toImport.length > IMPORT_MAX_ORDERS) return setError(`That's ${toImport.length} orders; import at most ${IMPORT_MAX_ORDERS} at a time.`);
    const newProducts = [];
    for (const p of fileProducts) {
      const d = decisionFor(p);
      if (d.mode !== "new") continue;
      const cost = parseMoney(d.cost);
      if (Number.isNaN(cost)) return setError(`Cost for "${p.name}": enter an amount like 12.50, or leave it blank.`);
      if (!d.name.trim()) return setError(`Give the new product "${p.name}" a name.`);
      newProducts.push({ key: p.key, name: d.name.trim(), sku: p.sku, fulfillment: d.fulfillment, price_cents: p.price, cost_cents: cost });
    }
    const payload = {
      file_name: file!.name,
      channel_id: channelId,
      create_contacts: createContacts,
      mapping: Object.fromEntries(Object.entries(mapping).filter(([, v]) => v)),
      new_products: newProducts,
      orders: toImport.map((o) => ({
        ref: o.ref,
        order_date: o.order_date!,
        status: o.status,
        discount_cents: o.discount_cents,
        shipping_charged_cents: o.shipping_charged_cents,
        tax_cents: o.tax_cents,
        fees_cents: o.fees_cents,
        customer: o.customer,
        items: o.items.map((i) => {
          const d = decisionFor(i);
          return {
            product_id: d.mode === "existing" ? d.productId : null,
            product_key: d.mode === "new" ? i.key : null,
            description: i.name.slice(0, 200),
            quantity: i.quantity,
            unit_price_cents: i.unit_price_cents,
          };
        }),
      })),
    };
    start(async () => {
      const r = await importOrders(JSON.stringify(payload));
      if ("error" in r) {
        setError(r.error);
        toast.error(r.error);
        return;
      }
      setResult(r);
      setFile(null);
      toast.success(`Imported ${r.imported} ${r.imported === 1 ? "order" : "orders"}.`);
      router.refresh();
    });
  }

  if (result) {
    return (
      <Card>
        <CardContent className="flex flex-col gap-3 pt-6">
          <p className="flex items-center gap-2 text-lg font-semibold">
            <CheckCircle2Icon className="size-5 text-emerald-600 dark:text-emerald-400" /> Imported {result.imported} {result.imported === 1 ? "order" : "orders"}
          </p>
          <ul className="list-inside list-disc text-sm text-muted-foreground">
            {result.skipped > 0 && <li>{result.skipped} skipped because they were already imported</li>}
            {result.contacts_created > 0 && <li>{result.contacts_created} new {result.contacts_created === 1 ? "contact" : "contacts"} added</li>}
            {result.products_created > 0 && <li>{result.products_created} new {result.products_created === 1 ? "product" : "products"} added</li>}
            <li>Stock, money entries, customer history, the dashboard and reports are already updated.</li>
          </ul>
          <div className="flex flex-wrap gap-2">
            <Link href="/orders" className={buttonVariants()}>View orders</Link>
            <Button variant="outline" onClick={() => setResult(null)}>Import another file</Button>
          </div>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <Card>
        <CardHeader>
          <CardTitle>1. Choose the file</CardTitle>
          <CardDescription>
            Download your orders as a CSV file from your store (or fill in our template), then pick it here. Nothing is
            saved until you press Import at the end.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm font-medium">
            Sales channel
            <NativeSelect value={channelId} onChange={(e) => onChannel(e.target.value)} className="w-56" aria-invalid={!!error && !channelId}>
              <option value="">Where are these orders from?</option>
              {channels.filter((c) => c.active || c.id === channelId).map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </NativeSelect>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            CSV file
            <Input type="file" accept=".csv,text/csv" onChange={(e) => onFile(e.target.files?.[0])} className="w-72" />
          </label>
          <a href="/order-import-template.csv" download className={cn(buttonVariants({ variant: "outline" }))}>
            <DownloadIcon /> Template
          </a>
        </CardContent>
      </Card>

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          <AlertTriangleIcon className="mt-0.5 size-4 shrink-0" /> {error}
        </p>
      )}

      {file && (
        <Card>
          <CardHeader>
            <CardTitle>2. Match the columns</CardTitle>
            <CardDescription>
              {file.name}: {file.rows.length} {file.rows.length === 1 ? "row" : "rows"}. We guessed which column is which;
              fix anything that&apos;s wrong. {channel ? `Your choices are remembered for ${channel.name}.` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {IMPORT_FIELDS.map((f) => {
                const col = mapping[f.key as ImportField];
                const sample = col ? file.rows.find((r) => r[file.headers.indexOf(col)]?.trim())?.[file.headers.indexOf(col)] : undefined;
                const required = "required" in f && f.required;
                return (
                  <label key={f.key} className="grid gap-1 text-sm">
                    <span className="font-medium">
                      {f.label}
                      {required && <span className="text-destructive"> *</span>}
                      {"help" in f && <span className="font-normal text-muted-foreground"> · {f.help}</span>}
                    </span>
                    <NativeSelect
                      value={col ?? ""}
                      onChange={(e) => setMapping((m) => ({ ...m, [f.key]: e.target.value || undefined }))}
                    >
                      <option value="">— Not in this file —</option>
                      {file.headers.map((h, i) => (
                        <option key={`${h}-${i}`} value={h}>{h || `(column ${i + 1})`}</option>
                      ))}
                    </NativeSelect>
                    {sample !== undefined && <span className="truncate text-xs text-muted-foreground">e.g. {sample}</span>}
                  </label>
                );
              })}
            </div>
            {dateDetect === "ambiguous" && (
              <label className="grid max-w-sm gap-1 text-sm">
                <span className="font-medium">Dates like 03/04/2026 mean</span>
                <NativeSelect value={dateChoice} onChange={(e) => setDateChoice(e.target.value as DateOrder)}>
                  <option value="mdy">Month/Day/Year (March 4): Etsy, Shopify, most US tools</option>
                  <option value="dmy">Day/Month/Year (3 April)</option>
                </NativeSelect>
              </label>
            )}
            {mapProblems.length > 0 && (
              <ul className="list-inside list-disc text-sm text-destructive">
                {mapProblems.map((p) => <li key={p}>{p}</li>)}
              </ul>
            )}
          </CardContent>
        </Card>
      )}

      {file && orders.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>3. Check and import</CardTitle>
            <CardDescription>
              {orders.length} {orders.length === 1 ? "order" : "orders"} in the file: {counts.new} to import
              {counts.duplicate ? ` · ${counts.duplicate} already imported (skipped)` : ""}
              {counts.unpaid ? ` · ${counts.unpaid} not paid yet (skipped)` : ""}
              {counts.problem ? ` · ${counts.problem} need attention (skipped, see below)` : ""}.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {fileProducts.length > 0 && (
              <section className="flex flex-col gap-2">
                <h3 className="text-sm font-semibold">Products</h3>
                <p className="text-xs text-muted-foreground">
                  {unmatched.length
                    ? `${unmatched.length} of ${fileProducts.length} products in the file aren't in your catalog yet. Pick an existing product or add it as new. Enter its cost so profit is right.`
                    : `All ${fileProducts.length} products in the file matched your catalog. Change any match below if it's wrong.`}
                </p>
                <div className="overflow-x-auto rounded-lg border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>In the file</TableHead>
                        <TableHead className="text-right">Units</TableHead>
                        <TableHead>Use</TableHead>
                        <TableHead>Details</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {fileProducts.map((p) => {
                        const d = decisionFor(p);
                        const set = (next: Decision) => setDecisions((all) => ({ ...all, [p.key]: next }));
                        return (
                          <TableRow key={p.key}>
                            <TableCell className="max-w-64">
                              <p className="truncate font-medium" title={p.name}>{p.name}</p>
                              <p className="text-xs text-muted-foreground">{p.sku ? `SKU ${p.sku} · ` : ""}{formatMoney(p.price)}</p>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{p.units}</TableCell>
                            <TableCell>
                              <NativeSelect
                                aria-label={`What to do with ${p.name}`}
                                value={d.mode === "existing" ? d.productId : d.mode}
                                onChange={(e) => {
                                  const v = e.target.value;
                                  if (v === "new") set({ mode: "new", name: p.name, fulfillment: "pod", cost: "" });
                                  else if (v === "none") set({ mode: "none" });
                                  else set({ mode: "existing", productId: v });
                                }}
                                className="w-60"
                              >
                                <option value="new">➕ Add as a new product</option>
                                <option value="none">Just the name (no product, no cost)</option>
                                <optgroup label="Your products">
                                  {products.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                </optgroup>
                              </NativeSelect>
                            </TableCell>
                            <TableCell>
                              {d.mode === "new" ? (
                                <div className="flex flex-wrap items-center gap-2">
                                  <Input value={d.name} onChange={(e) => set({ ...d, name: e.target.value })} aria-label="New product name" className="w-52" />
                                  <NativeSelect value={d.fulfillment} onChange={(e) => set({ ...d, fulfillment: e.target.value as Fulfillment })} aria-label="Fulfillment" className="w-40">
                                    <option value="pod">Print-on-demand</option>
                                    <option value="inhouse">In-house stock</option>
                                  </NativeSelect>
                                  <Input
                                    value={d.cost}
                                    onChange={(e) => set({ ...d, cost: e.target.value })}
                                    placeholder={d.fulfillment === "pod" ? "POD cost per unit" : "Cost per unit"}
                                    aria-label="Cost per unit"
                                    inputMode="decimal"
                                    className="w-36"
                                  />
                                </div>
                              ) : d.mode === "none" ? (
                                <span className="text-xs text-muted-foreground">Counted as a sale with no cost; no stock change.</span>
                              ) : (
                                <span className="text-xs text-muted-foreground">
                                  {(() => {
                                    const c = products.find((x) => x.id === d.productId);
                                    return c ? `${c.fulfillment === "pod" ? "Print-on-demand" : "In-house stock"} · list price ${formatMoney(c.price_cents)}` : "";
                                  })()}
                                </span>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
                {fileProducts.some((p) => { const d = decisionFor(p); return d.mode === "new" && d.fulfillment === "inhouse"; }) && (
                  <p className="text-xs text-muted-foreground">
                    New in-house products start with 0 in stock, so shipped orders will show negative stock until you record a restock.
                  </p>
                )}
              </section>
            )}

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" checked={createContacts} onChange={(e) => setCreateContacts(e.target.checked)} className="mt-0.5 size-4 accent-primary" />
              <span>
                Add new customers to Contacts
                <span className="block text-xs text-muted-foreground">
                  Customers are matched by email (or exact name if there&apos;s no email). Unticked: orders from unknown customers are
                  imported without a customer.
                </span>
              </span>
            </label>

            <section className="flex flex-col gap-2">
              <h3 className="text-sm font-semibold">Orders</h3>
              <div className="overflow-x-auto rounded-lg border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Store order</TableHead>
                      <TableHead>Date</TableHead>
                      <TableHead>Customer</TableHead>
                      <TableHead>Items</TableHead>
                      <TableHead className="text-right">Total</TableHead>
                      <TableHead className="text-right">Fees</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Result</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {[...orders]
                      .sort((a, b) => Number(outcomeOf(a) === "new") - Number(outcomeOf(b) === "new"))
                      .slice(0, 200)
                      .map((o) => {
                        const out = outcomeOf(o);
                        const total = o.items.reduce((s, i) => s + i.quantity * i.unit_price_cents, 0) - o.discount_cents + o.shipping_charged_cents + o.tax_cents;
                        const who = o.customer ? (o.customer.email || `${o.customer.first_name} ${o.customer.last_name}`.trim()) : "";
                        const known = isKnown(o.customer);
                        return (
                          <TableRow key={o.ref} className={cn(out !== "new" && "text-muted-foreground")}>
                            <TableCell className="font-medium">{o.ref}</TableCell>
                            <TableCell className="whitespace-nowrap">{o.order_date ?? "—"}</TableCell>
                            <TableCell className="max-w-48">
                              <span className="block truncate" title={who}>{who || "—"}</span>
                              {who && out === "new" && (
                                <span className="text-xs text-muted-foreground">{known ? "Existing contact" : createContacts ? "New contact" : "Not added"}</span>
                              )}
                            </TableCell>
                            <TableCell className="max-w-48">
                              <span className="block truncate" title={o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ")}>
                                {o.items.map((i) => `${i.quantity} × ${i.name}`).join(", ") || "—"}
                              </span>
                            </TableCell>
                            <TableCell className="text-right tabular-nums">{formatMoney(total)}</TableCell>
                            <TableCell className="text-right tabular-nums" title={o.fees_estimated ? "Estimated from the channel's fee settings" : undefined}>
                              {formatMoney(o.fees_cents)}{o.fees_estimated && o.fees_cents > 0 ? "*" : ""}
                            </TableCell>
                            <TableCell>{o.status === "unpaid" ? "Not paid" : ORDER_STATUS_LABELS[o.status]}</TableCell>
                            <TableCell>
                              <Badge variant={out === "new" ? "default" : out === "problem" ? "destructive" : "secondary"}>{OUTCOME_LABEL[out]}</Badge>
                              {out === "problem" && <p className="mt-1 max-w-48 whitespace-normal text-xs text-destructive">{o.problems.join("; ")}</p>}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                  </TableBody>
                </Table>
              </div>
              <p className="text-xs text-muted-foreground">
                {orders.length > 200 ? `Showing 200 of ${orders.length} (problems first). ` : ""}
                {orders.some((o) => o.fees_estimated && o.fees_cents > 0) && channel
                  ? `* Fees estimated from ${channel.name}'s settings (${channel.fee_percent}% + ${formatMoney(channel.fee_fixed_cents)}). `
                  : ""}
                Total = items − discount + shipping + tax.
              </p>
            </section>

            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={doImport} disabled={pending || toImport.length === 0 || !channelId} size="lg">
                <FileUpIcon /> {pending ? "Importing…" : `Import ${toImport.length} ${toImport.length === 1 ? "order" : "orders"}`}
              </Button>
              {!channelId && <span className="text-sm text-destructive">Pick the sales channel first (step 1).</span>}
              {channelId && toImport.length === 0 && <span className="text-sm text-muted-foreground">Nothing new to import in this file.</span>}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
