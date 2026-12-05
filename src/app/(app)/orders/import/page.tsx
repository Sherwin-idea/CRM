import { ImportWizard } from "@/components/orders/import-wizard";
import { UndoImportButton } from "@/components/orders/undo-import-button";
import { PageHeader } from "@/components/page-header";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { importPageData } from "@/lib/data/imports";
import { formatDateTime } from "@/lib/dates";

export const metadata = { title: "Import orders" };

export default async function ImportOrdersPage() {
  const d = await importPageData();

  return (
    <>
      <PageHeader
        back={{ href: "/orders", label: "Orders" }}
        title="Import orders"
        description="Bring in orders from a CSV file exported by your store (Shopify, Etsy, WooCommerce, Square…) or a spreadsheet."
      />
      <ImportWizard
        channels={d.channels}
        products={d.products}
        existingRefs={d.existingRefs}
        contactEmails={d.contactEmails}
        contactNames={d.contactNames}
        savedMappings={d.savedMappings}
      />

      <Card className="mt-8">
        <CardHeader>
          <CardTitle>Past imports</CardTitle>
          <CardDescription>Undo removes exactly the orders an import added, and puts stock and money back.</CardDescription>
        </CardHeader>
        <CardContent>
          {d.history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No imports yet.</p>
          ) : (
            <ul className="flex flex-col divide-y">
              {d.history.map((h) => (
                <li key={h.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm">
                  <div className="min-w-0">
                    <p className="truncate font-medium">{h.file_name}</p>
                    <p className="text-muted-foreground">
                      {formatDateTime(h.created_at)}
                      {h.creator ? ` · ${h.creator.display_name}` : ""}
                      {h.channel ? ` · ${h.channel.name}` : ""} · {h.order_count} {h.order_count === 1 ? "order" : "orders"}
                      {h.skipped_count ? `, ${h.skipped_count} skipped` : ""}
                      {h.contacts_created ? `, ${h.contacts_created} new ${h.contacts_created === 1 ? "contact" : "contacts"}` : ""}
                      {h.products_created ? `, ${h.products_created} new ${h.products_created === 1 ? "product" : "products"}` : ""}
                    </p>
                  </div>
                  <UndoImportButton id={h.id} label={h.file_name} />
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </>
  );
}
