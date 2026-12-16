import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { Camera, CameraOff } from "lucide-react";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { MovementForm } from "@/components/movement-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { findByBarcode, productQuery, sortParts } from "@/lib/inventory";
import { formatProductStock, formatQty, sortUnits } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/scan")({
  head: () => ({ meta: [{"title": "Scan \u2014 Stockroom"}, {"name": "description", "content": "Scan Stockroom product and component-carton barcodes to find stock and record movements."}, {"property": "og:title", "content": "Scan \u2014 Stockroom"}, {"property": "og:description", "content": "Scan Stockroom product and component-carton barcodes to find stock and record movements."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  component: Scan,
});

function Scan() {
  const t = useT();
  const [typed, setTyped] = useState("");
  const [code, setCode] = useState<string | null>(null);
  const [camera, setCamera] = useState(false);

  const lookup = useQuery({
    queryKey: ["barcode", code],
    queryFn: () => findByBarcode(code ?? ""),
    enabled: code !== null,
  });
  const found = lookup.data;
  // Keeps the stock figure fresh after a movement is recorded.
  const live = useQuery({ ...productQuery(found?.product.id ?? ""), enabled: Boolean(found) });
  const product = live.data ?? found?.product;
  const units = product ? sortUnits(product.product_units) : [];
  const smallest = units[units.length - 1];
  const parts = product ? sortParts(product.product_parts) : [];
  const scannedPart = parts.find((p) => p.id === found?.partId);
  const scannedUnit = scannedPart ? smallest : units.find((u) => u.id === found?.unitId);

  function submit(value: string) {
    const clean = value.trim();
    if (!clean) return;
    setCode(clean);
    setTyped("");
    setCamera(false);
  }

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("Scan")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Use a handheld scanner, type the number, or open the camera.")}
        </p>
      </div>

      <form
        className="grid grid-cols-[minmax(0,1fr)_auto] items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(typed);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="barcode">{t("Barcode")}</Label>
          <Input
            id="barcode"
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            className="h-11 bg-card font-mono text-base"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <Button type="submit" size="lg">
          {t("Look up")}
        </Button>
      </form>

      <Button variant="outline" onClick={() => setCamera((c) => !c)}>
        {camera ? (
          <CameraOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Camera className="h-4 w-4" aria-hidden="true" />
        )}
        {camera ? t("Close camera") : t("Scan with camera")}
      </Button>
      {camera && <BarcodeScanner onDetected={submit} />}

      {code !== null && lookup.isPending && (
        <p className="text-sm text-muted-foreground">{t("Looking up {code}…", { code })}</p>
      )}
      {lookup.isError && (
        <p role="alert" className="text-sm text-destructive">
          {t("The lookup failed. Please try again.")}
        </p>
      )}

      {code !== null && lookup.isSuccess && !found && (
        <div className="rounded-md border border-dashed p-6 text-center">
          <p className="font-medium">
            {t("No product has barcode")} <span className="font-mono">{code}</span>
          </p>
          <Button asChild className="mt-4">
            <Link to="/products" search={{ barcode: code }}>
              {t("Add it as a new product")}
            </Link>
          </Button>
        </div>
      )}

      {product && scannedUnit && smallest && (
        <div className="space-y-5 rounded-md border bg-card p-5">
          <div>
            <p className="font-mono text-xs text-muted-foreground">
              {code} · SKU {product.sku}
            </p>
            <h2 className="mt-1 text-2xl font-bold">
              <Link
                to="/products/$productId"
                params={{ productId: product.id }}
                className="underline-offset-4 hover:underline"
              >
                {product.name}
              </Link>
            </h2>
            <p className="mt-2 text-sm">
              {t("Scanned:")}{" "}
              <span className="font-semibold">
                {scannedPart ? t("Carton {label}", { label: scannedPart.label }) : t(scannedUnit.name)}
              </span>
              {scannedUnit.id !== smallest.id && (
                <span className="font-mono text-muted-foreground">
                  {" "}
                  (= {formatQty(scannedUnit.base_qty)} {t(smallest.name)})
                </span>
              )}
            </p>
            <p className="mt-1 font-mono text-sm" data-testid="scan-stock">
              {t("In stock:")} {formatProductStock(product.stock_base, units, parts.length, t)}
            </p>
            {scannedPart && (
              <p className="mt-1 font-mono text-sm" data-testid="scan-part-stock">
                {t("Carton {label} in stock:", { label: scannedPart.label })} {formatQty(scannedPart.stock)}
              </p>
            )}
          </div>
          <MovementForm
            key={`${product.id}-${scannedUnit.id}-${scannedPart?.id ?? "set"}`}
            product={product}
            defaultUnitId={scannedUnit.id}
            {...(scannedPart ? { defaultPartId: scannedPart.id } : {})}
          />
        </div>
      )}
    </div>
  );
}
