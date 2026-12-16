import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer } from "lucide-react";
import { BarcodeImage } from "@/components/barcode-image";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { productQuery, sortParts } from "@/lib/inventory";
import { sortUnits } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/products/$productId_/labels")({
  head: () => ({ meta: [{"title": "Barcode labels \u2014 Stockroom"}, {"name": "description", "content": "Print Stockroom barcode labels for products and their numbered component cartons."}, {"property": "og:title", "content": "Barcode labels \u2014 Stockroom"}, {"property": "og:description", "content": "Print Stockroom barcode labels for products and their numbered component cartons."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData(productQuery(params.productId)),
  component: Labels,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Labels() {
  const t = useT();
  const { productId } = Route.useParams();
  const { data: product } = useSuspenseQuery(productQuery(productId));
  const [copies, setCopies] = useState("1");
  const n = Math.min(Math.max(Math.floor(Number(copies)) || 1, 1), 100);

  const labels = [
    ...sortParts(product.product_parts).map((p) => ({
      key: p.id,
      title: t("Carton {label}", { label: p.label }),
      barcode: p.barcode,
    })),
    ...sortUnits(product.product_units)
      .reverse()
      .map((u) => ({ key: u.id, title: t(u.name), barcode: u.barcode })),
  ];
  const printable = labels.flatMap((l) => (l.barcode ? [{ ...l, barcode: l.barcode }] : []));
  const missing = labels.filter((l) => !l.barcode);

  return (
    <div className="space-y-6">
      <div className="space-y-4 print:hidden">
        <Link
          to="/products/$productId"
          params={{ productId }}
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {product.name}
        </Link>
        <h1 className="text-3xl font-bold">{t("Barcode labels")}</h1>
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1.5">
            <Label htmlFor="copies">{t("Copies of each label")}</Label>
            <Input
              id="copies"
              type="number"
              min="1"
              max="100"
              step="1"
              className="w-32 bg-card"
              value={copies}
              onChange={(e) => setCopies(e.target.value)}
            />
          </div>
          <Button onClick={() => window.print()} disabled={printable.length === 0}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {t("Print labels")}
          </Button>
        </div>
        {missing.length > 0 && (
          <p className="text-sm text-muted-foreground">
            {t("No barcode yet for: {list}. Generate one on the product page to print it.", { list: missing.map((m) => m.title).join(", ") })}
          </p>
        )}
        {printable.length === 0 && (
          <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
            {t("This product has no barcodes to print yet.")}
          </p>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 print:grid-cols-2 print:gap-2">
        {printable.flatMap((label) =>
          Array.from({ length: n }, (_, i) => (
            <div
              key={`${label.key}-${i}`}
              data-testid="label"
              className="break-inside-avoid rounded-md border bg-card p-4 text-center print:border-foreground"
            >
              <p className="truncate font-display text-base font-bold">{product.name}</p>
              <p className="font-mono text-xs text-muted-foreground">SKU {product.sku}</p>
              <p className="mt-1 text-lg font-semibold">{label.title}</p>
              <div className="mt-2 flex justify-center">
                <BarcodeImage value={label.barcode} />
              </div>
            </div>
          )),
        )}
      </div>
    </div>
  );
}
