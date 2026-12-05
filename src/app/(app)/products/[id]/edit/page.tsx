import { notFound } from "next/navigation";
import { PageHeader } from "@/components/page-header";
import { ProductForm } from "@/components/products/product-form";
import { getDefaultChannel, getProduct, listCategories } from "@/lib/data/catalog";
import { listSuppliers } from "@/lib/data/contacts";
import { updateProduct } from "../../actions";
import { requireId } from "@/lib/ids";

export const metadata = { title: "Edit product" };

export default async function EditProductPage({ params }: PageProps<"/products/[id]/edit">) {
  const id = requireId((await params).id);
  const [product, categories, suppliers, channel] = await Promise.all([
    getProduct(id),
    listCategories(),
    listSuppliers(),
    getDefaultChannel(),
  ]);
  if (!product) notFound();
  return (
    <>
      <PageHeader title={`Edit ${product.name}`} back={{ href: `/products/${id}`, label: "Back" }} />
      <ProductForm
        action={updateProduct.bind(null, id)}
        product={product}
        categories={categories}
        suppliers={suppliers}
        defaultChannel={channel}
        cancelHref={`/products/${id}`}
      />
    </>
  );
}
