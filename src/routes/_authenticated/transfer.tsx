import { tNow, useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Download, Upload } from "lucide-react";
import { toast } from "sonner";
import { selectClass } from "@/components/movement-form";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import { supabase } from "@/integrations/supabase/client";
import { categoriesQuery } from "@/lib/categories";
import { categoriesOf, friendlyError, productsQuery, type Product } from "@/lib/inventory";
import {
  buildTable,
  COLUMNS,
  filterProducts,
  planImport,
  type ColumnKey,
  type ImportAction,
  type ImportPlan,
  type StockFilter,
} from "@/lib/transfer";
import { downloadBlob, fileToTable, tableToExcel, tableToPdf } from "@/lib/transfer-files";
import { formatQty } from "@/lib/units";

const STOCK_FILTERS: { value: StockFilter; label: string }[] = [
  { value: "all", label: "All items" },
  { value: "in", label: "In stock" },
  { value: "out", label: "Out of stock" },
  { value: "low", label: "Low on stock" },
];

interface Search {
  q?: string;
  location?: string;
  category?: string;
  stock?: StockFilter;
}

export const Route = createFileRoute("/_authenticated/transfer")({
  validateSearch: (s: Record<string, unknown>): Search => {
    const out: Search = {};
    const q = s["q"];
    const location = s["location"];
    const stock = s["stock"];
    const category = s["category"];
    if (typeof category === "string" && category) out.category = category;
    else if (typeof category === "number") out.category = String(category);
    if (typeof q === "string" && q) out.q = q;
    else if (typeof q === "number") out.q = String(q);
    if (typeof location === "string" && location) out.location = location;
    else if (typeof location === "number") out.location = String(location);
    if (stock === "in" || stock === "out" || stock === "low") out.stock = stock;
    return out;
  },
  head: () => ({ meta: [{"title": "Export and import \u2014 Stockroom"}, {"name": "description", "content": "Export and import Stockroom inventory, product quantities and component cartons as Excel or PDF."}, {"property": "og:title", "content": "Export and import \u2014 Stockroom"}, {"property": "og:description", "content": "Export and import Stockroom inventory, product quantities and component cartons as Excel or PDF."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productsQuery),
      context.queryClient.ensureQueryData(categoriesQuery),
    ]),
  component: TransferPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function TransferPage() {
  const t = useT();
  const { data: products } = useSuspenseQuery(productsQuery);
  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{t("Export and import")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Download your items as Excel or PDF, or bring a list back in.")}
        </p>
      </div>
      <ExportSection products={products} />
      <ImportSection products={products} />
    </div>
  );
}

function ExportSection({ products }: { products: Product[] }) {
  const t = useT();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const [keys, setKeys] = useState<ColumnKey[]>(["sku", "name", "quantity", "location"]);
  const [busy, setBusy] = useState(false);
  const shown = filterProducts(products, search);
  const table = buildTable(shown, keys);

  const setFilter = (key: keyof Search, value: string) =>
    void navigate({
      to: ".",
      replace: true,
      search: (prev) => {
        const next: Search = { ...prev };
        delete next[key];
        if (key === "stock") {
          if (value === "in" || value === "out" || value === "low") next.stock = value;
        } else if (value) next[key] = value;
        return next;
      },
    });

  async function download(kind: "excel" | "pdf") {
    setBusy(true);
    try {
      const date = new Date().toISOString().slice(0, 10);
      if (kind === "excel") {
        downloadBlob(await tableToExcel(table), `stockroom-inventory-${date}.xlsx`);
      } else {
        downloadBlob(
          await tableToPdf(table, `Stockroom inventory — ${date}`),
          `stockroom-inventory-${date}.pdf`,
        );
      }
    } catch (e) {
      console.error(e);
      toast.error(t("The file couldn't be created. Please try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="space-y-5 rounded-md border bg-card p-5">
      <h2 className="text-lg font-semibold">{t("Export")}</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label htmlFor="ex-category">{t("Category")}</Label>
          <select
            id="ex-category"
            className={selectClass}
            value={search.category ?? ""}
            onChange={(e) => setFilter("category", e.target.value)}
          >
            <option value="">{t("All categories")}</option>
            {categoriesOf(products).map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ex-q">{t("Name or SKU contains")}</Label>
          <Input id="ex-q" value={search.q ?? ""} onChange={(e) => setFilter("q", e.target.value)} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ex-location">{t("Shelf location contains")}</Label>
          <Input
            id="ex-location"
            value={search.location ?? ""}
            onChange={(e) => setFilter("location", e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="ex-stock">{t("Stock")}</Label>
          <select
            id="ex-stock"
            className={selectClass}
            value={search.stock ?? "all"}
            onChange={(e) => setFilter("stock", e.target.value)}
          >
            {STOCK_FILTERS.map((f) => (
              <option key={f.value} value={f.value}>
                {t(f.label)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <fieldset>
        <legend className="text-sm font-medium">{t("Columns to include")}</legend>
        <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {COLUMNS.map((c) => (
            <label key={c.key} className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={keys.includes(c.key)}
                onCheckedChange={(on) =>
                  setKeys((k) => (on === true ? [...k, c.key] : k.filter((x) => x !== c.key)))
                }
              />
              {t(c.label)}
            </label>
          ))}
        </div>
        {!keys.includes("sku") && (
          <p className="mt-2 text-xs text-muted-foreground">
            {t("Without the SKU column this file can't be imported back later.")}
          </p>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={busy || keys.length === 0 || shown.length === 0} onClick={() => void download("excel")}>
          <Download className="h-4 w-4" aria-hidden="true" />
          {t("Download Excel")}
        </Button>
        <Button
          variant="outline"
          disabled={busy || keys.length === 0 || shown.length === 0}
          onClick={() => void download("pdf")}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {t("Download PDF")}
        </Button>
        <span className="text-sm text-muted-foreground" data-testid="export-count">
          {t("{shown} of {total} items", { shown: shown.length, total: products.length })}
        </span>
      </div>

      {shown.length > 0 && keys.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          <table className="w-full text-sm" data-testid="export-preview">
            <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                {(table[0] ?? []).map((h) => (
                  <th key={String(h)} className="px-3 py-2 font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.slice(1, 9).map((row, r) => (
                <tr key={shown[r]?.id ?? r} className="border-b last:border-0">
                  {row.map((value, i) => (
                    <td key={i} className="px-3 py-2">
                      {typeof value === "number" ? formatQty(value) : value}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {shown.length > 8 && (
            <p className="border-t px-3 py-2 text-xs text-muted-foreground">
              {t("Showing the first 8 — the file has all {n}.", { n: shown.length })}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

function describe(a: ImportAction): string {
  const t = tNow;
  const empty = t("(empty)");
  const parts: string[] = [];
  if (a.kind === "create") parts.push(t('New item "{name}"', { name: a.name ?? "" }));
  else if (a.name !== undefined) parts.push(`${t("Name")} → ${a.name}`);
  if (a.category !== undefined) parts.push(`${t("Category")} → ${a.category} › ${a.subcategory ?? ""}`);
  if (a.location !== undefined) parts.push(`${t("Shelf")} → ${a.location || empty}`);
  if (a.reorder !== undefined) parts.push(`${t("Low-stock level")} → ${formatQty(a.reorder)}`);
  if (a.cartonShelves !== undefined) parts.push(`${t("Carton shelves")} → ${a.cartonShelves.map((s) => `${s.label}: ${s.location || empty}`).join(", ")}`);
  if (a.cartons !== undefined) parts.push(`${t("Split into {n} cartons", { n: a.cartons })} (1/${a.cartons}…${a.cartons}/${a.cartons})`);
  if (a.stockChange !== 0) {
    parts.push(`${t("Stock")} ${a.stockChange > 0 ? "+" : "−"}${formatQty(Math.abs(a.stockChange))}`);
  }
  return [...parts, ...a.notes.map((note) => t(note))].join(" · ") || t("No changes");
}

async function applyAction(a: ImportAction, products: Product[]) {
  let productId = a.productId;
  let unitId = products
    .find((p) => p.id === productId)
    ?.product_units.find((u) => u.contains_unit_id === null)?.id;

  if (a.kind === "create") {
    const created = await supabase.rpc("create_product", {
      _sku: a.sku,
      _name: a.name ?? a.sku,
      _base_unit: a.unit ?? "Piece",
      ...(a.barcode ? { _barcode: a.barcode } : {}),
      _reorder_level: a.reorder ?? 0,
    });
    if (created.error) throw created.error;
    productId = created.data;
    const unit = await supabase
      .from("product_units")
      .select("id")
      .eq("product_id", productId)
      .is("contains_unit_id", null)
      .single();
    if (unit.error) throw unit.error;
    unitId = unit.data.id;
  }
  if (!productId) throw new Error("Item not found");

  const fields = {
    ...(a.kind !== "create" && a.name !== undefined ? { name: a.name } : {}),
    ...(a.location !== undefined ? { shelf_location: a.location } : {}),
    ...(a.category !== undefined && a.subcategory !== undefined
      ? { category: a.category, subcategory: a.subcategory }
      : {}),
    ...(a.kind !== "create" && a.reorder !== undefined ? { reorder_level: a.reorder } : {}),
  };
  if (Object.keys(fields).length > 0) {
    const { error } = await supabase.from("products").update(fields).eq("id", productId);
    if (error) throw error;
  }
  // Cartons first: an item can only be split before any stock is recorded.
  if (a.cartons !== undefined) {
    const { error } = await supabase.rpc("split_product_into_cartons", {
      _product_id: productId,
      _count: a.cartons,
    });
    if (error) throw error;
  }
  if (a.cartonShelves !== undefined) {
    const cartons = await supabase.from("product_parts").select("id, label").eq("product_id", productId);
    if (cartons.error) throw cartons.error;
    for (const shelf of a.cartonShelves) {
      const carton = cartons.data.find((c) => c.label === shelf.label);
      if (!carton) continue;
      const { error } = await supabase.from("product_parts").update({ shelf_location: shelf.location }).eq("id", carton.id);
      if (error) throw error;
    }
  }
  if (a.stockChange !== 0) {
    if (!unitId) throw new Error("Item has no unit");
    const { error } = await supabase.from("stock_movements").insert({
      product_id: productId,
      unit_id: unitId,
      direction: a.stockChange > 0 ? "in" : "out",
      quantity: Math.abs(a.stockChange),
      reason: "Import",
    });
    if (error) throw error;
  }
}

function ImportSection({ products }: { products: Product[] }) {
  const t = useT();
  const queryClient = useQueryClient();
  const syncSheet = useSheetSync();
  const { data: categories } = useSuspenseQuery(categoriesQuery);
  const [fileName, setFileName] = useState("");
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const [inputKey, setInputKey] = useState(0);
  const changes = plan?.actions.filter((a) => a.kind !== "unchanged") ?? [];

  async function choose(file: File | undefined) {
    setPlan(null);
    if (!file) return;
    setFileName(file.name);
    try {
      setPlan(planImport(await fileToTable(file), products, categories));
    } catch (e) {
      console.error(e);
      toast.error(e instanceof Error ? t(e.message) : t("This file couldn't be read."));
    }
  }

  const apply = useMutation({
    mutationFn: async () => {
      const failed: string[] = [];
      for (const action of changes) {
        try {
          await applyAction(action, products);
        } catch (e) {
          failed.push(`${action.sku}: ${friendlyError(e)}`);
        }
      }
      return failed;
    },
    onSuccess: async (failed) => {
      const done = changes.length - failed.length;
      if (done > 0) toast.success(t("Items imported: {n}", { n: done }));
      failed.forEach((f) => toast.error(f));
      setPlan(null);
      setInputKey((k) => k + 1);
      syncSheet();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
      ]);
    },
  });

  return (
    <section className="space-y-4 rounded-md border bg-card p-5">
      <h2 className="text-lg font-semibold">{t("Import")}</h2>
      <p className="text-sm text-muted-foreground">
        {t("Choose an Excel file (.xlsx) or a PDF exported from here. Items are matched by SKU: known SKUs are updated, new SKUs are added. Recognised columns: SKU, Name, Category, Subcategory, Quantity, Unit, Shelf location, Barcode, Low-stock level, Cartons (how many numbered cartons make up the item). For an item made of several cartons, write each carton's shelf in Shelf location as \"1/4: A1, 2/4: B2\". A new item needs a category and subcategory from the category list. Nothing changes until you confirm.")}
      </p>
      <div className="space-y-1.5">
        <Label htmlFor="import-file">{t("File to import")}</Label>
        <Input
          key={inputKey}
          id="import-file"
          type="file"
          accept=".xlsx,.pdf"
          className="max-w-md"
          onChange={(e) => void choose(e.target.files?.[0])}
        />
      </div>

      {plan && (
        <div className="space-y-3" data-testid="import-plan">
          <p className="text-sm font-medium">
            {fileName}: {t("{changes} changes, {same} already up to date", { changes: changes.length, same: plan.actions.length - changes.length })}
          </p>
          {plan.errors.length > 0 && (
            <ul className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
              {plan.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {changes.length > 0 && (
            <div className="max-h-96 overflow-auto rounded-md border">
              <table className="w-full text-sm">
                <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th className="px-3 py-2 font-medium">{t("SKU")}</th>
                    <th className="px-3 py-2 font-medium">{t("What will change")}</th>
                  </tr>
                </thead>
                <tbody>
                  {changes.map((a) => (
                    <tr key={a.sku} className="border-b last:border-0">
                      <td className="whitespace-nowrap px-3 py-2 font-mono text-xs">{a.sku}</td>
                      <td className="px-3 py-2">{describe(a)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Button disabled={changes.length === 0 || apply.isPending} onClick={() => apply.mutate()}>
            <Upload className="h-4 w-4" aria-hidden="true" />
            {apply.isPending ? t("Importing…") : t("Apply changes ({n})", { n: changes.length })}
          </Button>
        </div>
      )}
    </section>
  );
}
