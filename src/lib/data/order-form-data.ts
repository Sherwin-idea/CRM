import "server-only";
import type { ProductOption } from "@/components/orders/order-form";
import { listChannels, listProducts, productUnitCost } from "@/lib/data/catalog";
import { listContactOptions } from "@/lib/data/contacts";

/** Everything the order form needs to show its pickers. */
export async function orderFormData() {
  const [products, channels, contacts] = await Promise.all([
    listProducts({ active: "all" }),
    listChannels(),
    listContactOptions(),
  ]);
  const productOptions: ProductOption[] = products.map((p) => ({
    id: p.id,
    name: p.name,
    price_cents: p.price_cents,
    fulfillment: p.fulfillment,
    unit_cost_cents: productUnitCost(p),
    stock_qty: p.stock_qty,
    active: p.active,
  }));
  return { products: productOptions, channels, contacts };
}
