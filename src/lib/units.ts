import { english, type Translate } from "./i18n";
// Unit conversion rules. Every product has one smallest unit; each larger unit
// holds a number of another unit of the same product (carton = 12 pieces,
// master carton = 6 cartons, so a master carton = 72 pieces).

export interface UnitLink {
  id: string;
  contains_qty: number | null;
  contains_unit_id: string | null;
}

export interface SizedUnit {
  id: string;
  name: string;
  base_qty: number;
}

/** How many smallest units one of `unitId` holds, following the chain of inner units. */
export function smallestUnitsIn(unitId: string, units: UnitLink[]): number {
  let factor = 1;
  let current = units.find((u) => u.id === unitId);
  const seen = new Set<string>();
  while (current) {
    if (seen.has(current.id)) throw new Error("Units contain each other in a loop");
    seen.add(current.id);
    if (current.contains_unit_id === null || current.contains_qty === null) return factor;
    factor *= current.contains_qty;
    const innerId: string = current.contains_unit_id;
    current = units.find((u) => u.id === innerId);
  }
  throw new Error("Unknown unit");
}

/** Converts a quantity of a unit into smallest units. */
export function toSmallest(quantity: number, unit: Pick<SizedUnit, "base_qty">): number {
  return quantity * unit.base_qty;
}

/** Largest unit first. */
export function sortUnits<T extends SizedUnit>(units: T[]): T[] {
  return [...units].sort((a, b) => b.base_qty - a.base_qty);
}

/** Splits a stock count in smallest units into whole larger units plus the remainder. */
export function breakdown<T extends SizedUnit>(
  smallestQty: number,
  units: T[],
): { unit: T; qty: number }[] {
  let rest = smallestQty;
  const parts: { unit: T; qty: number }[] = [];
  for (const unit of sortUnits(units)) {
    if (unit.base_qty === 1) {
      parts.push({ unit, qty: Math.round(rest * 1000) / 1000 });
      rest = 0;
    } else {
      const qty = Math.floor(rest / unit.base_qty + 1e-9);
      parts.push({ unit, qty });
      rest -= qty * unit.base_qty;
    }
  }
  return parts;
}

export function formatQty(n: number): string {
  return new Intl.NumberFormat("en", { maximumFractionDigits: 3 }).format(n);
}

export function formatBreakdown(smallestQty: number, units: SizedUnit[], tr: Translate = english): string {
  const parts = breakdown(smallestQty, units).filter((p) => p.qty !== 0);
  if (parts.length === 0) return "0";
  return parts.map((p) => `${formatQty(p.qty)} ${tr(p.unit.name)}`).join(" + ");
}

/** Component cartons assemble into products; they are never conversion factors. */
export function formatProductStock(
  stock: number,
  units: SizedUnit[],
  componentCount: number,
  tr: Translate = english,
): string {
  return componentCount > 0
    ? tr("{n} complete products", { n: formatQty(stock) })
    : formatBreakdown(stock, units, tr);
}
