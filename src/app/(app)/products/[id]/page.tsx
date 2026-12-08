import Link from "next/link";
import { notFound } from "next/navigation";
import { AlertTriangleIcon, PencilIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { ConfirmDeleteButton } from "@/components/confirm-delete-button";
import { AdjustStockForm, RestockForm } from "@/components/inventory/stock-forms";
import { PageHeader } from "@/components/page-header";
import { ProductThumb } from "@/components/products/product-thumb";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getProfiles } from "@/lib/auth";
import { getDefaultChannel, getProduct, isLowStock, productMargin } from "@/lib/data/catalog";
import { listSuppliers } from "@/lib/data/contacts";
import { formatDate, formatDateTime, todayISO } from "@/lib/dates";
import { centsToInput, formatMoney, formatPercent } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { cn } from "@/lib/utils";
import { ACTIVE_ORDER_STATUSES, FULFILLMENT_LABELS, STOCK_REASON_LABELS, type StockReason } from "@/lib/types";
import { adjustStock, recordRestock } from "../../inventory/actions";
import { deleteProduct } from "../actions";
import { requireId } from "@/lib/ids";

export async function generateMetadata({ params }: PageProps<"/products/[id]">) {
  const p = await getProduct((await params).id);
  return { title: p?.name ?? "Product" };
}

export default async function ProductPage({ params }: PageProps<"/products/[id]">) {
  const id = requireId((await params).id);
  const supabase = await createClient();
  const [product, channel, people, suppliers, { data: sold }] = await Promise.all([
    getProduct(id),
    getDefaultChannel(),
    getProfiles(),
    listSuppliers(),
    supabase
      .from("order_items")
      .select("quantity, unit_price_cents, order:orders!inner(status)")
      .eq("product_id", id)
      .in("order.status", ACTIVE_ORDER_STATUSES),
  ]);
  if (!product) notFound();

  const inhouse = product.fulfillment === "inhouse";
  const [{ data: movements }, { data: restocks }] = inhouse
    ? await Promise.all([
        supabase
          .from("stock_movements")
          .select("id, qty_change, reason, note, created_at, created_by, order:orders(id, order_number)")
          .eq("product_id", id)
          .order("created_at", { ascending: false })
          .limit(100),
        supabase
          .from("restocks")
          .select("id, quantity, unit_cost_cents, restock_date, note, supplier:contacts(first_name, last_name)")
          .eq("product_id", id)
          .order("restock_date", { ascending: false })
          .limit(50),
      ])
    : [{ data: null }, { data: null }];

  const m = productMargin(product, channel);
  const unitsSold = (sold ?? []).reduce((s, r) => s + r.quantity, 0);
  const revenue = (sold ?? []).reduce((s, r) => s + r.quantity * r.unit_price_cents, 0);
  const byId = new Map(people.map((p) => [p.id, p.display_name]));
  const supplier = suppliers.find((s) => s.id === product.supplier_id);

  return (
    <>
      <PageHeader
        back={{ href: "/products", label: "Products" }}
        title={
          <span className="flex items-center gap-3">
            <ProductThumb path={product.photo_path} size={56} />
            <span>
              {product.name}
              {!product.active && <Badge variant="secondary" className="ml-2 align-middle">Inactive</Badge>}
            </span>
          </span>
        }
        description={[FULFILLMENT_LABELS[product.fulfillment], product.sku, product.category].filter(Boolean).join(" · ")}
        actions={
          <>
            <ButtonLink href={`/products/${id}/edit`} variant="outline">
              <PencilIcon /> Edit
            </ButtonLink>
            <ConfirmDeleteButton what={product.name} onDelete={deleteProduct.bind(null, id)} />
          </>
        }
      />

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Margin per sale</CardTitle>
            <CardDescription>Fees estimated for {channel?.name ?? "your default channel"} (change in Settings).</CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1.5 text-sm">
              <dt>Selling price</dt>
              <dd className="text-right">{formatMoney(m.price)}</dd>
              <dt className="text-muted-foreground">− {inhouse ? "Unit cost" : `POD base cost${product.pod_provider ? ` (${product.pod_provider})` : ""}`}</dt>
              <dd className="text-right text-muted-foreground">{formatMoney(m.productCost)}</dd>
              {!inhouse && (
                <>
                  <dt className="text-muted-foreground">− POD shipping</dt>
                  <dd className="text-right text-muted-foreground">{formatMoney(m.shippingCost)}</dd>
                </>
              )}
              <dt className="text-muted-foreground">− Platform & payment fees (est.)</dt>
              <dd className="text-right text-muted-foreground">{formatMoney(m.fees)}</dd>
              <dt className="border-t pt-1.5 font-medium">True margin</dt>
              <dd className={cn("border-t pt-1.5 text-right font-semibold", m.margin < 0 && "text-destructive")}>
                {formatMoney(m.margin)} ({formatPercent(m.margin, m.price)})
              </dd>
            </dl>
            <p className="mt-4 text-sm text-muted-foreground">
              Sold so far: <span className="text-foreground">{unitsSold}</span> units for{" "}
              <span className="text-foreground">{formatMoney(revenue)}</span>
            </p>
            {product.notes && <p className="mt-3 text-sm whitespace-pre-wrap">{product.notes}</p>}
          </CardContent>
        </Card>

        {inhouse && (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                Stock: {product.stock_qty}
                {isLowStock(product) && (
                  <Badge variant="destructive">
                    <AlertTriangleIcon /> {product.stock_qty <= 0 ? "Out of stock" : "Low stock"}
                  </Badge>
                )}
              </CardTitle>
              <CardDescription>
                Reorder at {product.reorder_level ?? "—"} · Unit cost {formatMoney(product.unit_cost_cents)} · Stock value{" "}
                {formatMoney(Math.max(product.stock_qty, 0) * (product.unit_cost_cents ?? 0))}
                {supplier ? ` · Supplier: ${supplier.name}` : ""}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-8">
              <section>
                <h3 className="mb-3 text-sm font-medium">Record a restock</h3>
                <RestockForm
                  action={recordRestock.bind(null, id)}
                  suppliers={suppliers}
                  defaultSupplierId={product.supplier_id}
                  defaultUnitCost={centsToInput(product.unit_cost_cents)}
                  today={todayISO()}
                />
              </section>
              <section>
                <h3 className="mb-3 text-sm font-medium">Adjust stock</h3>
                <AdjustStockForm action={adjustStock.bind(null, id)} />
              </section>
            </CardContent>
          </Card>
        )}
      </div>

      {inhouse && (
        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Stock history</CardTitle>
            </CardHeader>
            <CardContent>
              {!movements?.length ? (
                <p className="text-sm text-muted-foreground">No stock changes yet.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>When</TableHead>
                      <TableHead>Change</TableHead>
                      <TableHead>Why</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(movements as unknown as {
                      id: number; qty_change: number; reason: StockReason; note: string | null; created_at: string;
                      created_by: string | null; order: { id: string; order_number: number } | null;
                    }[]).map((mv) => (
                      <TableRow key={mv.id}>
                        <TableCell className="text-xs text-muted-foreground">
                          {formatDateTime(mv.created_at)}
                          {mv.created_by && byId.get(mv.created_by) ? ` · ${byId.get(mv.created_by)}` : ""}
                        </TableCell>
                        <TableCell className={cn("font-medium", mv.qty_change < 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400")}>
                          {mv.qty_change > 0 ? `+${mv.qty_change}` : mv.qty_change}
                        </TableCell>
                        <TableCell className="text-sm whitespace-normal">
                          {STOCK_REASON_LABELS[mv.reason]}
                          {mv.order && (
                            <> · <Link className="underline-offset-4 hover:underline" href={`/orders/${mv.order.id}`}>#{mv.order.order_number}</Link></>
                          )}
                          {mv.note && !mv.order && <span className="text-muted-foreground"> · {mv.note}</span>}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Restocks</CardTitle>
              <CardDescription>Each restock is recorded as an “Inventory purchases” expense (cash spent, not counted against profit).</CardDescription>
            </CardHeader>
            <CardContent>
              {!restocks?.length ? (
                <p className="text-sm text-muted-foreground">No restocks yet.</p>
              ) : (
                <ul className="flex flex-col divide-y text-sm">
                  {(restocks as unknown as {
                    id: string; quantity: number; unit_cost_cents: number; restock_date: string; note: string | null;
                    supplier: { first_name: string; last_name: string | null } | null;
                  }[]).map((r) => (
                    <li key={r.id} className="flex justify-between gap-3 py-2">
                      <span>
                        {formatDate(r.restock_date)} · {r.quantity} × {formatMoney(r.unit_cost_cents)}
                        {r.supplier && <span className="text-muted-foreground"> · {[r.supplier.first_name, r.supplier.last_name].filter(Boolean).join(" ")}</span>}
                        {r.note && <span className="text-muted-foreground"> · {r.note}</span>}
                      </span>
                      <span className="font-medium">{formatMoney(r.quantity * r.unit_cost_cents)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
