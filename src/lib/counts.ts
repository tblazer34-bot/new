import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { sortParts, type Product } from "./inventory";

async function fetchCounts() {
  const { data, error } = await supabase
    .from("stock_counts")
    .select("*")
    .order("started_at", { ascending: false });
  if (error) throw error;
  return data;
}

async function fetchTotals(countId: string) {
  const rows: { product_id: string | null; part_id: string | null; counted: number | null }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("stock_count_totals")
      .select("product_id, part_id, counted")
      .eq("count_id", countId)
      .order("product_id")
      .range(from, from + 999);
    if (error) throw error;
    rows.push(...data);
    if (data.length < 1000) return rows;
  }
}

async function fetchRecentScans(countId: string) {
  const { data, error } = await supabase
    .from("stock_count_scans")
    .select("id, batch_id, label, quantity, created_at, products(name)")
    .eq("count_id", countId)
    .order("created_at", { ascending: false })
    .limit(60);
  if (error) throw error;
  // A complete-set scan stores one row per carton; show it once.
  const seen = new Set<string>();
  return data.filter((s) => (seen.has(s.batch_id) ? false : (seen.add(s.batch_id), true))).slice(0, 15);
}

export type StockCount = Awaited<ReturnType<typeof fetchCounts>>[number];
export type CountTotal = Awaited<ReturnType<typeof fetchTotals>>[number];

export const countsQuery = queryOptions({ queryKey: ["counts"], queryFn: fetchCounts });
export const countTotalsQuery = (countId: string) =>
  queryOptions({ queryKey: ["counts", countId, "totals"], queryFn: () => fetchTotals(countId) });
export const recentScansQuery = (countId: string) =>
  queryOptions({ queryKey: ["counts", countId, "scans"], queryFn: () => fetchRecentScans(countId) });

export interface CountLine {
  product: Product;
  scanned: boolean;
  /** Smallest units, or complete sets for a multi-carton product. */
  counted: number;
  difference: number;
  /** Per-carton counts for a multi-carton product. */
  cartons: { label: string; counted: number; onRecord: number }[];
}

/** Compares what was scanned with the stock on record, product by product. */
export function compareCount(products: Product[], totals: CountTotal[], scannedOnly = false): CountLine[] {
  return products.map((product) => {
    const mine = totals.filter((t) => t.product_id === product.id);
    const parts = sortParts(product.product_parts);
    if (parts.length === 0) {
      const counted = scannedOnly && mine.length === 0
        ? product.stock_base
        : mine.reduce((sum, t) => sum + (t.counted ?? 0), 0);
      return {
        product,
        scanned: mine.length > 0,
        counted,
        difference: counted - product.stock_base,
        cartons: [],
      };
    }
    const cartons = parts.map((part) => ({
      label: part.label,
      counted: mine.find((t) => t.part_id === part.id)?.counted ?? (scannedOnly ? part.stock : 0),
      onRecord: part.stock,
    }));
    const counted = Math.min(...cartons.map((c) => c.counted));
    return {
      product,
      scanned: mine.length > 0,
      counted,
      difference: counted - product.stock_base,
      cartons,
    };
  });
}
