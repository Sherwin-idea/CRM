import Link from "next/link";
import { AlertTriangleIcon, PlusIcon } from "lucide-react";
import { ButtonLink } from "@/components/button-link";
import { PageHeader } from "@/components/page-header";
import { ProductThumb } from "@/components/products/product-thumb";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isLowStock, listProducts } from "@/lib/data/catalog";
import { formatMoney } from "@/lib/money";
import { cn } from "@/lib/utils";

export const metadata = { title: "Inventory" };

// In-house products only. Print-on-demand items never hold stock.
export default async function InventoryPage() {
  const products = await listProducts({ fulfillment: "inhouse", active: "all" });
  const low = products.filter((p) => p.active && isLowStock(p));
  const value = products.reduce((s, p) => s + Math.max(p.stock_qty, 0) * (p.unit_cost_cents ?? 0), 0);
  const units = products.reduce((s, p) => s + Math.max(p.stock_qty, 0), 0);

  return (
    <>
      <PageHeader
        title="Inventory"
        description={`In-house products · ${units} units on hand · stock value ${formatMoney(value)}`}
        actions={
          <ButtonLink href="/products/new" variant="outline">
            <PlusIcon /> Add product
          </ButtonLink>
        }
      />

      {low.length > 0 && (
        <Card className="mb-6 border-destructive/40">
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-destructive">
              <AlertTriangleIcon className="size-5" /> Low stock ({low.length})
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y text-sm">
              {low.map((p) => (
                <li key={p.id} className="flex items-center justify-between gap-3 py-2">
                  <Link href={`/products/${p.id}`} className="font-medium hover:underline">{p.name}</Link>
                  <span>
                    <span className="font-medium text-destructive">{p.stock_qty}</span>
                    <span className="text-muted-foreground"> left · reorder at {p.reorder_level}</span>
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {products.length === 0 ? (
        <div className="rounded-lg border border-dashed p-10 text-center text-sm text-muted-foreground">
          No in-house products yet. Add a product and choose “In-house” to track its stock here.
        </div>
      ) : (
        <div className="rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead className="text-right">In stock</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Reorder at</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Unit cost</TableHead>
                <TableHead className="text-right">Value</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((p) => (
                <TableRow key={p.id} className={cn("relative", !p.active && "opacity-60")}>
                  <TableCell>
                    <span className="flex items-center gap-3">
                      <ProductThumb path={p.photo_path} size={32} />
                      <Link href={`/products/${p.id}`} className="font-medium whitespace-normal after:absolute after:inset-0 hover:underline">
                        {p.name}
                      </Link>
                      {isLowStock(p) && <Badge variant="destructive">Low</Badge>}
                    </span>
                  </TableCell>
                  <TableCell className={cn("text-right font-medium", isLowStock(p) && "text-destructive")}>{p.stock_qty}</TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{p.reorder_level ?? "—"}</TableCell>
                  <TableCell className="hidden text-right sm:table-cell">{formatMoney(p.unit_cost_cents)}</TableCell>
                  <TableCell className="text-right">{formatMoney(Math.max(p.stock_qty, 0) * (p.unit_cost_cents ?? 0))}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      <p className="mt-3 text-xs text-muted-foreground">
        To restock or adjust, open a product. Stock goes down automatically when an order with in-house items is marked
        Shipped, and comes back if that order is cancelled or refunded.
      </p>
    </>
  );
}
