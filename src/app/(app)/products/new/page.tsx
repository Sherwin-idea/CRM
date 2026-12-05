import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/products/product-form";
import { getDefaultChannel, listCategories } from "@/lib/data/catalog";
import { listSuppliers } from "@/lib/data/contacts";
import { createProduct } from "../actions";

export const metadata = { title: "New product" };

export default async function NewProductPage() {
  const [categories, suppliers, channel] = await Promise.all([listCategories(), listSuppliers(), getDefaultChannel()]);
  return (
    <>
      <PageHeader title="New product" back={{ href: "/products", label: "Products" }} />
      <ProductForm
        action={createProduct}
        categories={categories}
        suppliers={suppliers}
        defaultChannel={channel}
        cancelHref="/products"
      />
    </>
  );
}
