import { tNow } from "./i18n";
import { queryOptions } from "@tanstack/react-query";
import { notFound } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { matchesMovementProduct, movementDateRange, type MovementFilters } from "@/lib/movement-search";

async function fetchProducts() {
  const { data, error } = await supabase
    .from("products")
    .select("*, product_units(*), product_parts(*)")
    .order("name");
  if (error) throw error;
  return data;
}

async function fetchProduct(id: string) {
  const { data, error } = await supabase
    .from("products")
    .select("*, product_units(*), product_parts(*)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!data) throw notFound();
  return data;
}

async function fetchMovements(productId?: string, filters: MovementFilters = {}) {
  let query = supabase
    .from("stock_movements")
    .select("*, products(name, sku), product_units(name), product_parts(label)")
    .order("created_at", { ascending: false })
    .limit(200);
  if (productId) query = query.eq("product_id", productId);
  if (filters.date) {
    const { start, end } = movementDateRange(filters.date);
    query = query.gte("created_at", start).lt("created_at", end);
  }
  if (filters.sku || filters.barcode) {
    const products = await fetchProducts();
    const ids = products.filter((product) => matchesMovementProduct(product, filters)).map((product) => product.id);
    if (ids.length === 0) return [];
    query = query.in("product_id", ids);
  }
  const { data, error } = await query;
  if (error) throw error;
  return data;
}

export type Product = Awaited<ReturnType<typeof fetchProducts>>[number];
export type Unit = Product["product_units"][number];
export type Part = Product["product_parts"][number];
export type Movement = Awaited<ReturnType<typeof fetchMovements>>[number];

export const productsQuery = queryOptions({ queryKey: ["products"], queryFn: fetchProducts });

export const productQuery = (id: string) =>
  queryOptions({ queryKey: ["products", id], queryFn: () => fetchProduct(id) });

export const movementsQuery = (productId?: string, filters: MovementFilters = {}) =>
  queryOptions({
    queryKey: ["movements", productId ?? "all", filters],
    queryFn: () => fetchMovements(productId, filters),
  });

/** Finds the product whose unit or carton carries this barcode, and which one it is. */
export async function findByBarcode(barcode: string) {
  const unit = await supabase
    .from("product_units")
    .select("id, product_id")
    .eq("barcode", barcode)
    .maybeSingle();
  if (unit.error) throw unit.error;
  if (unit.data) {
    return { unitId: unit.data.id, partId: null, product: await fetchProduct(unit.data.product_id) };
  }
  const part = await supabase
    .from("product_parts")
    .select("id, product_id")
    .eq("barcode", barcode)
    .maybeSingle();
  if (part.error) throw part.error;
  if (!part.data) return null;
  return { unitId: null, partId: part.data.id, product: await fetchProduct(part.data.product_id) };
}

/** The categories already in use, alphabetically, for suggestions and filters. */
export function categoriesOf(products: Pick<Product, "category">[]): string[] {
  return [...new Set(products.map((p) => p.category.trim()).filter(Boolean))].sort((a, b) =>
    a.localeCompare(b),
  );
}

export function sortParts(parts: Part[]): Part[] {
  return [...parts].sort((a, b) => a.position - b.position);
}

export async function generateBarcode(): Promise<string> {
  const { data, error } = await supabase.rpc("generate_barcode");
  if (error) throw error;
  return data;
}

export function isLowStock(p: Pick<Product, "stock_base" | "reorder_level">): boolean {
  return p.reorder_level > 0 && p.stock_base <= p.reorder_level;
}

export function friendlyError(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === "23505") return tNow("That SKU, unit name or barcode is already in use.");
  if (e?.code === "23503") return tNow("This can't be removed because stock movements or other units use it.");
  return tNow(e?.message ?? "Something went wrong. Please try again.");
}
