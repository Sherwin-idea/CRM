import Link from "next/link";
import { PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/page-header";
import { ProductThumb } from "@/components/products/product-thumb";
import { UrlFilters } from "@/components/url-filters";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { getDefaultChannel, isLowStock, listCategories, listProducts, productMargin, productUnitCost } from "@/lib/data/catalog";
import { formatMoney, formatPercent } from "@/lib/money";
import { cn } from "@/lib/utils";
import { FULFILLMENT_LABELS } from "@/lib/types";

export const metadata = { title: "Products" };

export default async function ProductsPage({ searchParams }: PageProps<"/products">) {
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string) : undefined);
  const query = { q: one("q"), fulfillment: one("fulfillment"), active: one("active"), category: one("category") };
  const [products, categories, channel] = await Promise.all([listProducts(query), listCategories(), getDefaultChannel()]);

  return (
    <>
      <PageHeader
        title="Products"
        description={`${products.length} ${products.length === 1 ? "product" : "products"}${channel ? ` · margins include ${channel.name} fees` : ""}`}
        actions={
          <ButtonLink href="/products/new">
            <PlusIcon /> Add product
          </ButtonLink>
        }
      />
      <UrlFilters
        placeholder="Search name, SKU or category…"
        filters={[
          { key: "fulfillment", label: "Fulfillment", all: "POD & in-house", options: [{ value: "pod", label: "Print-on-demand" }, { value: "inhouse", label: "In-house" }] },
          { key: "active", label: "Active", defaultValue: "active", options: [{ value: "active", label: "Active only" }, { value: "inactive", label: "Inactive only" }, { value: "all", label: "Active & inactive" }] },
          { key: "category", label: "Category", all: "All categories", options: categories.map((c) => ({ value: c, label: c })) },
        ]}
      />

      {products.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No products here yet. Add your first one!
        </div>
      ) : (
        <>
          <ul className="flex flex-col divide-y rounded-lg border md:hidden">
            {products.map((p) => {
              const m = productMargin(p, channel);
              return (
                <li key={p.id}>
                  <Link href={`/products/${p.id}`} className="flex items-center gap-3 p-3 active:bg-muted">
                    <ProductThumb path={p.photo_path} size={48} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-medium">{p.name}</p>
                      <p className="text-sm text-muted-foreground">
                        {formatMoney(p.price_cents)} · margin {formatMoney(m.margin)}
                        {p.fulfillment === "inhouse" && (
                          <span className={cn(isLowStock(p) && "font-medium text-destructive")}> · {p.stock_qty} in stock</span>
                        )}
                      </p>
                    </div>
                    <Badge variant="outline" className="shrink-0 font-normal">{p.fulfillment === "pod" ? "POD" : "In-house"}</Badge>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Product</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead className="text-right">Price</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                  <TableHead className="text-right">Margin</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {products.map((p) => {
                  const m = productMargin(p, channel);
                  return (
                    <TableRow key={p.id} className={cn("relative", !p.active && "opacity-60")}>
                      <TableCell>
                        <span className="flex items-center gap-3">
                          <ProductThumb path={p.photo_path} />
                          <span className="min-w-0">
                            <Link href={`/products/${p.id}`} className="font-medium after:absolute after:inset-0 hover:underline">
                              {p.name}
                            </Link>
                            <span className="block text-xs text-muted-foreground">
                              {[p.sku, p.category].filter(Boolean).join(" · ") || " "}
                            </span>
                          </span>
                        </span>
                      </TableCell>
                      <TableCell>{FULFILLMENT_LABELS[p.fulfillment]}</TableCell>
                      <TableCell className="text-right">{formatMoney(p.price_cents)}</TableCell>
                      <TableCell className="text-right">{formatMoney(productUnitCost(p))}</TableCell>
                      <TableCell className={cn("text-right", m.margin < 0 && "text-destructive")}>
                        {formatMoney(m.margin)} <span className="text-muted-foreground">({formatPercent(m.margin, p.price_cents)})</span>
                      </TableCell>
                      <TableCell className={cn("text-right", isLowStock(p) && "font-medium text-destructive")}>
                        {p.fulfillment === "inhouse" ? p.stock_qty : "—"}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </>
      )}
    </>
  );
}
