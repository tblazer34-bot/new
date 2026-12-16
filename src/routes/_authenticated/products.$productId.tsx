import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { ArrowLeft, Printer, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { MovementForm } from "@/components/movement-form";
import { MovementsTable } from "@/components/movements-table";
import { ProductPicture } from "@/components/product-picture";
import { CartonShelf } from "@/components/carton-shelf";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import { supabase } from "@/integrations/supabase/client";
import { CategoryFields } from "@/components/category-fields";
import { categoriesQuery } from "@/lib/categories";
import {
  friendlyError,
  isLowStock,
  movementsQuery,
  productQuery,
  sortParts,
  type Product,
} from "@/lib/inventory";
import { cartonShortages, shortageLabel } from "@/lib/carton-shortage";
import { removePictureFile } from "@/lib/pictures";
import { formatProductStock, formatQty, sortUnits } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/products/$productId")({
  head: () => ({ meta: [{"title": "Product \u2014 Stockroom"}, {"name": "description", "content": "Manage a Stockroom product, its component cartons, barcodes and stock movements."}, {"property": "og:title", "content": "Product \u2014 Stockroom"}, {"property": "og:description", "content": "Manage a Stockroom product, its component cartons, barcodes and stock movements."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context, params }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productQuery(params.productId)),
      context.queryClient.ensureQueryData(movementsQuery(params.productId)),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  component: ProductPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ProductPage() {
  const t = useT();
  const { productId } = Route.useParams();
  const { data: product } = useSuspenseQuery(productQuery(productId));
  const { data: movements } = useSuspenseQuery(movementsQuery(productId));
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const units = sortUnits(product.product_units);
  const smallest = units[units.length - 1];
  const parts = sortParts(product.product_parts);
  const shortages = cartonShortages(parts);

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["products"] });

  const removeProduct = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("products").delete().eq("id", product.id);
      if (error) throw error;
      await removePictureFile(product.image_path);
    },
    onSuccess: async () => {
      toast.success(t("Product deleted"));
      await navigate({ to: "/products" });
      await refresh();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-8">
      <div>
        <Link
          to="/products"
          className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4 rtl:rotate-180" aria-hidden="true" />
          {t("Products")}
        </Link>
        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="font-mono text-xs text-muted-foreground">SKU {product.sku}</p>
            <h1 className="text-3xl font-bold">{product.name}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/products/$productId/labels" params={{ productId: product.id }}>
              <Printer className="h-4 w-4" aria-hidden="true" />
              {t("Print barcode labels")}
            </Link>
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={removeProduct.isPending}
            onClick={() => {
              if (window.confirm(t("Delete {name}?", { name: product.name }))) removeProduct.mutate();
            }}
          >
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            {t("Delete product")}
          </Button>
          </div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="min-w-0 space-y-6">
          <section className="rounded-md border bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">
              {parts.length > 0 ? t("Complete products in stock") : t("In stock")}
            </p>
            <p className="mt-2 font-mono text-4xl font-semibold" data-testid="stock-total">
              {formatQty(product.stock_base)}{" "}
              <span className="text-lg font-normal text-muted-foreground">{parts.length > 0 ? t("complete products") : t(smallest?.name ?? "")}</span>
            </p>
            {parts.length === 0 && (
              <p className="mt-2 font-mono text-sm" data-testid="stock-breakdown">
                = {formatProductStock(product.stock_base, units, 0, t)}
              </p>
            )}
            <DetailsForm
              key={`${product.category}|${product.subcategory}|${product.shelf_location}`}
              product={product}
              onSaved={refresh}
            />
            {shortages.length > 0 && (
              <p
                className="mt-3 rounded-md border border-signal bg-signal/10 px-3 py-2 text-sm"
                data-testid="carton-shortage"
              >
                <span className="font-semibold">{t("Incomplete set.")}</span>{" "}
                {shortages.map((s) => `${s.label}: ${shortageLabel(s, t)}`).join(", ")}
              </p>
            )}
            {isLowStock(product) && (
              <Badge variant="destructive" className="mt-3">
                {t("Low — at or below")} {formatQty(product.reorder_level)} {parts.length > 0 ? t("complete products") : t(smallest?.name ?? "")}
              </Badge>
            )}
          </section>

          <ProductPicture product={product} onSaved={refresh} />

          <section>
            <h2 className="mb-3 text-lg font-semibold">{t("Component cartons per product")}: {parts.length || 1}</h2>
            {parts.length > 0 ? (
              <div className="overflow-x-auto rounded-md border bg-card">
                <table className="w-full text-sm">
                  <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2 font-medium">{t("Carton")}</th>
                      <th className="px-3 py-2 font-medium">{t("Barcode")}</th>
                      <th className="px-3 py-2 font-medium">{t("In stock")}</th>
                      <th className="px-3 py-2 font-medium">{t("Shelf location")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parts.map((part) => {
                      const shortage = shortages.find((s) => s.label === part.label);
                      return (
                      <tr key={part.id} className={`border-b last:border-0 ${shortage ? "bg-signal/10" : ""}`}>
                        <td className="px-3 py-2.5 font-medium">{part.label}</td>
                        <td className="px-3 py-2.5 font-mono text-xs">{part.barcode ?? "—"}</td>
                        <td className="px-3 py-2.5 font-mono">
                          {formatQty(part.stock)}
                          {shortage && (
                            <Badge className="ms-2 bg-signal font-sans text-signal-foreground hover:bg-signal">
                              {shortageLabel(shortage, t)}
                            </Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5"><CartonShelf key={`${part.id}|${part.shelf_location}`} part={part} onSaved={refresh} /></td>
                      </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <SplitForm productId={product.id} onSaved={refresh} />
            )}
          </section>

          <section>
            <h2 className="mb-3 text-lg font-semibold">{t("Movement history")}</h2>
            <MovementsTable movements={movements} showProduct={false} />
          </section>
        </div>

        <aside className="h-fit min-w-0 rounded-md border bg-card p-5">
          <h2 className="mb-4 text-lg font-semibold">{t("Record a movement")}</h2>
          <MovementForm product={product} />
        </aside>
      </div>
    </div>
  );
}

function DetailsForm({ product, onSaved }: { product: Product; onSaved: () => Promise<void> }) {
  const t = useT();
  const syncSheet = useSheetSync();
  const { data: list } = useSuspenseQuery(categoriesQuery);
  const [choice, setChoice] = useState({
    category: product.category,
    subcategory: product.subcategory,
  });
  const [shelf, setShelf] = useState(product.shelf_location);
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase
        .from("products")
        .update({ ...choice, ...(product.product_parts.length === 0 ? { shelf_location: shelf.trim() } : {}) })
        .eq("id", product.id);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(t("Details saved"));
      syncSheet();
      await onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const unchanged =
    choice.category === product.category &&
    choice.subcategory === product.subcategory &&
    (product.product_parts.length > 0 || shelf.trim() === product.shelf_location);
  return (
    <form
      className="mt-4 grid items-end gap-3 border-t pt-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <CategoryFields idPrefix="item" list={list} value={choice} onChange={setChoice} />
      {product.product_parts.length === 0 && <div className="min-w-0 space-y-1.5">
        <Label htmlFor="shelf-location">{t("Shelf location")}</Label>
        <Input
          id="shelf-location"
          placeholder={t("Aisle 3 / Shelf B")}
          value={shelf}
          onChange={(e) => setShelf(e.target.value)}
        />
      </div>}
      <Button
        type="submit"
        variant="secondary"
        className="sm:justify-self-start"
        disabled={save.isPending || unchanged}
      >
        {save.isPending ? t("Saving…") : t("Save details")}
      </Button>
    </form>
  );
}

function SplitForm({ productId, onSaved }: { productId: string; onSaved: () => Promise<void> }) {
  const t = useT();
  const [count, setCount] = useState("4");
  const split = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.rpc("split_product_into_cartons", {
        _product_id: productId,
        _count: Math.floor(Number(count)),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(t("Cartons created with barcodes"));
      await onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <form
      className="space-y-3 rounded-md border border-dashed p-4"
      onSubmit={(e) => {
        e.preventDefault();
        split.mutate();
      }}
    >
      <p className="text-sm text-muted-foreground">
        {t("This product has one carton. For a product assembled from different cartons, such as a bed with 1/4, 2/4, 3/4 and 4/4, set up its component cartons before recording stock.")}
      </p>
      <div className="flex items-end gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="split-count">{t("Component cartons per product")}</Label>
          <Input
            id="split-count"
            type="number"
            min="2"
            max="50"
            step="1"
            required
            className="w-32"
            value={count}
            onChange={(e) => setCount(e.target.value)}
          />
        </div>
        <Button type="submit" variant="secondary" disabled={split.isPending}>
          {split.isPending ? t("Saving…") : t("Set up component cartons")}
        </Button>
      </div>
    </form>
  );
}

