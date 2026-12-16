import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Plus, WandSparkles } from "lucide-react";
import { toast } from "sonner";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { CategoryFields } from "@/components/category-fields";
import { categoriesQuery } from "@/lib/categories";
import type { CategoryNode } from "@/lib/category-list";
import {
  friendlyError,
  generateBarcode,
  isLowStock,
  productsQuery,
} from "@/lib/inventory";
import { pictureUrlsQuery } from "@/lib/pictures";
import { formatProductStock } from "@/lib/units";
import { shortageText } from "@/lib/carton-shortage";
import { shelfLocationsOf } from "@/lib/shelf-locations";
import { generateSku } from "@/lib/sku";

export const Route = createFileRoute("/_authenticated/products/")({
  validateSearch: (s: Record<string, unknown>): { q?: string; barcode?: string } => {
    const out: { q?: string; barcode?: string } = {};
    const q = s["q"];
    const barcode = s["barcode"];
    if (typeof q === "string" && q) out.q = q;
    if (typeof barcode === "string" && barcode) out.barcode = barcode;
    else if (typeof barcode === "number") out.barcode = String(barcode);
    return out;
  },
  head: () => ({ meta: [{"title": "Products \u2014 Stockroom"}, {"name": "description", "content": "Browse Stockroom products, complete-product stock, categories and shelf locations."}, {"property": "og:title", "content": "Products \u2014 Stockroom"}, {"property": "og:description", "content": "Browse Stockroom products, complete-product stock, categories and shelf locations."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productsQuery),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  component: Products,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Products() {
  const t = useT();
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data: pictures } = useQuery(
    pictureUrlsQuery(products.flatMap((p) => (p.image_path ? [p.image_path] : []))),
  );
  const q = (search.q ?? "").toLowerCase();
  const shown = products.filter(
    (p) =>
      !q ||
      p.name.toLowerCase().includes(q) ||
      p.sku.toLowerCase().includes(q) ||
      shelfLocationsOf(p).toLowerCase().includes(q) ||
      p.category.toLowerCase().includes(q) ||
      p.subcategory.toLowerCase().includes(q) ||
      p.product_units.some((u) => u.barcode?.toLowerCase().includes(q)),
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold">{t("Products")}</h1>
        <NewProductDialog initialBarcode={search.barcode} categories={categories} />
      </div>
      <Input
        type="search"
        aria-label={t("Search products")}
        placeholder={t("Search by name, SKU, barcode or shelf")}
        className="max-w-sm bg-card"
        value={search.q ?? ""}
        onChange={(e) =>
          void navigate({
            to: ".",
            replace: true,
            search: (prev) => {
              const { q: _q, ...rest } = prev;
              return e.target.value ? { ...rest, q: e.target.value } : rest;
            },
          })
        }
      />
      {shown.length === 0 ? (
        <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          {products.length === 0
            ? t("No products yet. Add your first one to get started.")
            : t("No products match your search.")}
        </p>
      ) : (
        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("SKU")}</th>
                <th className="px-3 py-2 font-medium">{t("Product")}</th>
                <th className="px-3 py-2 font-medium">{t("Category")}</th>
                <th className="px-3 py-2 font-medium">{t("In stock")}</th>
                <th className="px-3 py-2 font-medium">{t("Shelf")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className="border-b last:border-0">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs">{p.sku}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-3">
                      {p.image_path && pictures?.[p.image_path] ? (
                        <img
                          src={pictures[p.image_path]}
                          alt=""
                          width={40}
                          height={40}
                          loading="lazy"
                          className="h-10 w-10 shrink-0 rounded border object-cover"
                        />
                      ) : (
                        <span className="h-10 w-10 shrink-0 rounded border bg-muted" aria-hidden="true" />
                      )}
                      <Link
                        to="/products/$productId"
                        params={{ productId: p.id }}
                        className="min-w-0 font-medium underline-offset-4 hover:underline"
                      >
                        {p.name}
                      </Link>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{p.category ? `${p.category} › ${p.subcategory}` : "—"}
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {formatProductStock(p.stock_base, p.product_units, p.product_parts.length, t)}
                    {isLowStock(p) && (
                      <Badge variant="destructive" className="ms-2 font-sans">
                        {t("Low")}
                      </Badge>
                    )}
                    {shortageText(p.product_parts) && (
                      <>
                        <Badge className="ms-2 bg-signal font-sans text-signal-foreground hover:bg-signal">
                          {t("Incomplete set")}
                        </Badge>
                        <span className="mt-1 block font-sans text-xs text-muted-foreground">
                          {shortageText(p.product_parts, t)}
                        </span>
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2.5 text-muted-foreground">{shelfLocationsOf(p) || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function NewProductDialog({
  initialBarcode,
  categories,
}: {
  initialBarcode: string | undefined;
  categories: CategoryNode[];
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(initialBarcode !== undefined);
  const [form, setForm] = useState({
    sku: "",
    name: "",
    unit: "Product",
    barcode: initialBarcode ?? "",
    reorder: "0",
    cartons: "1",
    location: "",
  });
  const [choice, setChoice] = useState({ category: "", subcategory: "" });
  const [cartonLocations, setCartonLocations] = useState<Record<number, string>>({});
  const cartonCount = Math.min(50, Math.max(1, Math.floor(Number(form.cartons)) || 1));
  const set = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) =>
    setForm((f) => ({ ...f, [key]: e.target.value }));

  const skuGeneration = useMutation({
    mutationFn: () => queryClient.fetchQuery({ ...productsQuery, staleTime: 0 }),
    onSuccess: (products) => setForm((f) => ({
      ...f,
      sku: generateSku([...products.map((product) => product.sku), f.sku]),
    })),
    onError: (error) => toast.error(friendlyError(error)),
  });

  const create = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("create_product", {
        _sku: form.sku,
        _name: form.name,
        _base_unit: form.unit,
        _barcode: form.barcode,
        _reorder_level: Number(form.reorder) || 0,
      });
      if (error) throw error;
      const saved = await supabase
        .from("products")
        .update({ shelf_location: cartonCount === 1 ? form.location.trim() : "", ...choice })
        .eq("id", data);
      if (saved.error) throw saved.error;
      const cartons = Math.floor(Number(form.cartons));
      if (cartons > 1) {
        const split = await supabase.rpc("split_product_into_cartons", {
          _product_id: data,
          _count: cartons,
        });
        if (split.error) throw split.error;
        const parts = await supabase.from("product_parts").select("id, position").eq("product_id", data);
        if (parts.error) throw parts.error;
        for (const part of parts.data) {
          const location = cartonLocations[part.position]?.trim() ?? "";
          if (!location) continue;
          const savedPart = await supabase.from("product_parts").update({ shelf_location: location }).eq("id", part.id);
          if (savedPart.error) throw savedPart.error;
        }
      }
      return data;
    },
    onSuccess: async (id) => {
      toast.success(t("Product added"));
      await queryClient.invalidateQueries({ queryKey: ["products"] });
      await navigate({ to: "/products/$productId", params: { productId: id } });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button>
          <Plus className="h-4 w-4" aria-hidden="true" />
          {t("New product")}
        </Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t("New product")}</DialogTitle>
          <DialogDescription>
            {t("Product details")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            create.mutate();
          }}
        >
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="np-sku">{t("SKU")}</Label>
              <Input id="np-sku" required value={form.sku} onChange={set("sku")} />
              <Button
                type="button"
                variant="link"
                size="sm"
                className="h-auto max-w-full whitespace-normal px-0 py-1 text-start"
                disabled={skuGeneration.isPending || create.isPending}
                onClick={() => skuGeneration.mutate()}
              >
                <WandSparkles aria-hidden="true" />
                {skuGeneration.isPending ? t("Working…") : t("Generate SKU")}
              </Button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-unit">{t("Stock counting unit")}</Label>
              <Input id="np-unit" required value={form.unit} onChange={set("unit")} />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="np-name">{t("Product name")}</Label>
            <Input id="np-name" required value={form.name} onChange={set("name")} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="np-barcode">{t("Barcode (optional)")}</Label>
              <Input id="np-barcode" value={form.barcode} onChange={set("barcode")} />
              <button
                type="button"
                className="text-xs font-medium underline underline-offset-4"
                onClick={() =>
                  void generateBarcode()
                    .then((code) => setForm((f) => ({ ...f, barcode: code })))
                    .catch((e: unknown) => toast.error(friendlyError(e)))
                }
              >
                {t("Generate a barcode")}
              </button>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="np-reorder">{t("Low-stock level")}</Label>
              <Input
                id="np-reorder"
                type="number"
                min="0"
                step="any"
                value={form.reorder}
                onChange={set("reorder")}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <CategoryFields idPrefix="np" list={categories} value={choice} onChange={setChoice} />
          </div>
          {cartonCount === 1 && <div className="space-y-1.5">
            <Label htmlFor="np-location">{t("Shelf location (optional)")}</Label>
            <Input
              id="np-location"
              placeholder={t("Aisle 3 / Shelf B")}
              value={form.location}
              onChange={set("location")}
            />
          </div>}
          <div className="space-y-1.5">
            <Label htmlFor="np-cartons">{t("Component cartons per product")}</Label>
            <Input
              id="np-cartons"
              type="number"
              min="1"
              max="50"
              step="1"
              value={form.cartons}
              onChange={set("cartons")}
            />
            <p className="text-xs text-muted-foreground">
              {t("One carton, or distinct cartons assembled into one product (1/4 … 4/4).")}
            </p>
          </div>
          {cartonCount > 1 && <div className="space-y-2">
            {Array.from({ length: cartonCount }, (_, index) => {
              const position = index + 1;
              return <div key={position} className="grid grid-cols-[5rem_minmax(0,1fr)] items-center gap-3">
                <Label htmlFor={`np-shelf-${position}`}>{t("Carton {label}", { label: `${position}/${cartonCount}` })}</Label>
                <Input id={`np-shelf-${position}`} aria-label={t("Shelf location for carton {label}", { label: `${position}/${cartonCount}` })} placeholder={t("Aisle / Shelf (optional)")} value={cartonLocations[position] ?? ""} onChange={(event) => setCartonLocations((previous) => ({ ...previous, [position]: event.target.value }))} />
              </div>;
            })}
          </div>}
          <Button type="submit" className="w-full" disabled={create.isPending || skuGeneration.isPending}>
            {create.isPending ? t("Saving…") : t("Add product")}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
