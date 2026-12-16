import { addDays, parseISO } from "date-fns";

export type MovementFilters = { sku?: string; barcode?: string; date?: string };

export function matchesMovementProduct(
  product: { sku: string; product_units: { barcode: string | null }[]; product_parts: { barcode: string | null }[] },
  filters: MovementFilters,
): boolean {
  const sku = filters.sku?.trim().toLowerCase() ?? "";
  const barcode = filters.barcode?.trim().toLowerCase() ?? "";
  return (!sku || product.sku.toLowerCase().includes(sku)) &&
    (!barcode || [...product.product_units, ...product.product_parts].some((entry) =>
      entry.barcode?.toLowerCase().includes(barcode),
    ));
}

export function movementDateRange(date: string) {
  const start = parseISO(date);
  return { start: start.toISOString(), end: addDays(start, 1).toISOString() };
}

export function validateMovementFilters(search: Record<string, unknown>): MovementFilters {
  const filters: MovementFilters = {};
  for (const key of ["sku", "barcode"] as const) {
    const value = search[key];
    if (typeof value === "string" && value.trim()) filters[key] = value.trim();
  }
  const date = search["date"];
  if (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(parseISO(date).getTime())) filters.date = date;
  return filters;
}