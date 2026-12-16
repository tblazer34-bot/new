// Export and import of inventory lists: which columns exist, how products are
// filtered, and what an imported file would change. File reading and writing
// lives in transfer-files.ts.
import { findListed, type CategoryNode } from "./category-list";
import type { Product } from "./inventory";
import { exportShelfLocation, parseCartonShelves, shelfLocationsOf } from "./shelf-locations";
import { formatProductStock } from "./units";

export const COLUMNS = [
  { key: "sku", label: "SKU" },
  { key: "name", label: "Name" },
  { key: "category", label: "Category" },
  { key: "subcategory", label: "Subcategory" },
  { key: "quantity", label: "Quantity" },
  { key: "unit", label: "Unit" },
  { key: "breakdown", label: "Breakdown" },
  { key: "location", label: "Shelf location" },
  { key: "barcode", label: "Barcode" },
  { key: "reorder", label: "Low-stock level" },
  { key: "cartons", label: "Cartons" },
  { key: "cartonBarcodes", label: "Carton barcodes" },
] as const;

export type ColumnKey = (typeof COLUMNS)[number]["key"];
export type Cell = string | number;

const ALIASES: Record<string, ColumnKey> = {
  sku: "sku",
  name: "name",
  product: "name",
  "product name": "name",
  category: "category",
  subcategory: "subcategory",
  "sub category": "subcategory",
  "sub-category": "subcategory",
  quantity: "quantity",
  qty: "quantity",
  "in stock": "quantity",
  unit: "unit",
  "shelf location": "location",
  location: "location",
  shelf: "location",
  barcode: "barcode",
  "low-stock level": "reorder",
  "low stock level": "reorder",
  "reorder level": "reorder",
  cartons: "cartons",
  "number of cartons": "cartons",
  "carton barcodes": "cartonBarcodes",
};

export type StockFilter = "all" | "in" | "out" | "low";

export interface ExportFilter {
  q?: string;
  location?: string;
  category?: string;
  stock?: StockFilter;
}

function smallestUnit(p: Product) {
  return p.product_units.find((u) => u.contains_unit_id === null);
}

export function filterProducts(products: Product[], filter: ExportFilter): Product[] {
  const q = (filter.q ?? "").trim().toLowerCase();
  const loc = (filter.location ?? "").trim().toLowerCase();
  const cat = (filter.category ?? "").trim().toLowerCase();
  const stock = filter.stock ?? "all";
  return products.filter((p) => {
    if (q && !p.name.toLowerCase().includes(q) && !p.sku.toLowerCase().includes(q)) return false;
    if (cat && p.category.trim().toLowerCase() !== cat) return false;
    if (loc && !shelfLocationsOf(p).toLowerCase().includes(loc)) return false;
    if (stock === "in" && p.stock_base <= 0) return false;
    if (stock === "out" && p.stock_base > 0) return false;
    if (stock === "low" && !(p.reorder_level > 0 && p.stock_base <= p.reorder_level)) return false;
    return true;
  });
}

function cell(p: Product, key: ColumnKey): Cell {
  switch (key) {
    case "sku":
      return p.sku;
    case "name":
      return p.name;
    case "category":
      return p.category;
    case "subcategory":
      return p.subcategory;
    case "quantity":
      return p.stock_base;
    case "unit":
      return p.product_parts.length > 0 ? "Product" : smallestUnit(p)?.name ?? "";
    case "breakdown":
      return formatProductStock(p.stock_base, p.product_units, p.product_parts.length);
    case "location":
      return exportShelfLocation(p);
    case "barcode":
      return smallestUnit(p)?.barcode ?? "";
    case "reorder":
      return p.reorder_level;
    case "cartons":
      return p.product_parts.length || 1;
    case "cartonBarcodes":
      return [...p.product_parts]
        .sort((a, b) => a.position - b.position)
        .map((part) => `${part.label}: ${part.barcode ?? "—"}`)
        .join(", ");
  }
}

/** Header row followed by one row per product, with only the chosen columns. */
export function buildTable(products: Product[], keys: ColumnKey[]): Cell[][] {
  const chosen = COLUMNS.filter((c) => keys.includes(c.key));
  return [chosen.map((c) => c.label), ...products.map((p) => chosen.map((c) => cell(p, c.key)))];
}

export interface ImportAction {
  sku: string;
  kind: "create" | "update" | "unchanged";
  productId?: string;
  /** Field values to save (only the ones that change). */
  name?: string;
  location?: string;
  /** Shelf of each component carton that changes, by carton label (1/4 …). */
  cartonShelves?: { label: string; location: string }[];
  /** Always set together, and always a pair from the category list. */
  category?: string;
  subcategory?: string;
  reorder?: number;
  /** Only for new products. */
  unit?: string;
  barcode?: string;
  /** Split the item into this many numbered cartons (1/N … N/N). */
  cartons?: number;
  /** Smallest units to add (positive) or remove (negative). */
  stockChange: number;
  notes: string[];
}

export interface ImportPlan {
  actions: ImportAction[];
  errors: string[];
}

function parseNumber(value: Cell | undefined): number | null {
  if (value === undefined || value === "") return null;
  const n = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? n : null;
}

/** How many numbered cartons a cell asks for: 4, "4" or a list ending in "4/4". */
function parseCartons(value: Cell | undefined): number | "none" | "invalid" {
  if (value === undefined) return "none";
  const raw = String(value).trim();
  if (raw === "" || raw === "0") return "none";
  if (raw === "1") return "none"; // A single-carton product needs no component split.
  const listed = [...raw.matchAll(/\d+\s*\/\s*(\d+)/g)].map((m) => Number(m[1]));
  const n = listed.length > 0 ? Math.max(...listed) : Number(raw);
  return Number.isInteger(n) && n >= 2 && n <= 50 ? n : "invalid";
}

/**
 * Works out what an imported table would change. Items are matched by SKU.
 * A category and subcategory are only accepted when the pair is on the list,
 * and a new item is skipped without one.
 */
export function planImport(
  table: Cell[][],
  products: Product[],
  categories: CategoryNode[],
): ImportPlan {
  const errors: string[] = [];
  const headerIndex = table.findIndex((row) =>
    row.some((c) => String(c).trim().toLowerCase() === "sku"),
  );
  const header = table[headerIndex];
  if (!header) {
    return { actions: [], errors: ['The file needs a column called "SKU" to match items.'] };
  }
  const columns = new Map<ColumnKey, number>();
  header.forEach((h, i) => {
    const key = ALIASES[String(h).trim().toLowerCase()];
    if (key && !columns.has(key)) columns.set(key, i);
  });
  const read = (row: Cell[], key: ColumnKey): Cell | undefined => {
    const i = columns.get(key);
    return i === undefined ? undefined : row[i];
  };
  const text = (row: Cell[], key: ColumnKey): string | undefined => {
    const v = read(row, key);
    return v === undefined ? undefined : String(v).trim();
  };

  const bySku = new Map(products.map((p) => [p.sku.toLowerCase(), p]));
  const seen = new Set<string>();
  const actions: ImportAction[] = [];

  table.slice(headerIndex + 1).forEach((row, i) => {
    const line = headerIndex + i + 2;
    const sku = text(row, "sku") ?? "";
    if (!sku) {
      if (row.some((c) => String(c).trim() !== "")) errors.push(`Row ${line}: no SKU, skipped.`);
      return;
    }
    if (sku.toLowerCase() === "sku") return; // repeated header on a new page
    if (seen.has(sku.toLowerCase())) {
      errors.push(`Row ${line}: SKU ${sku} appears twice, second one skipped.`);
      return;
    }
    seen.add(sku.toLowerCase());

    const name = text(row, "name");
    const location = text(row, "location");
    const category = text(row, "category") || undefined;
    const subcategory = text(row, "subcategory") || undefined;
    const rawQty = read(row, "quantity");
    const rawReorder = read(row, "reorder");
    const quantity = parseNumber(rawQty);
    const reorder = parseNumber(rawReorder);
    const notes: string[] = [];
    if (rawQty !== undefined && rawQty !== "" && quantity === null) {
      notes.push("Quantity is not a number, ignored");
    }
    if (rawReorder !== undefined && rawReorder !== "" && reorder === null) {
      notes.push("Low-stock level is not a number, ignored");
    }

    const cartons = parseCartons(read(row, "cartons"));
    if (cartons === "invalid") notes.push("Cartons must be a whole number from 2 to 50, ignored");

    const listedShelves = location ? parseCartonShelves(location) : null;
    /** Shelves for the cartons of an item that is being split into `count` cartons. */
    const shelvesForNewCartons = (count: number | undefined) => {
      if (!listedShelves) {
        if (count !== undefined && location) notes.push(`Write each carton's shelf as "1/${count}: A1, 2/${count}: B2", shelf ignored`);
        return undefined;
      }
      if (count === undefined) {
        notes.push("The shelf lists component cartons, but this item has none, shelf ignored");
        return undefined;
      }
      const valid = new Set(Array.from({ length: count }, (_, n) => `${n + 1}/${count}`));
      const unknown = listedShelves.filter((s) => !valid.has(s.label)).map((s) => s.label);
      if (unknown.length > 0) notes.push(`No carton ${unknown.join(", ")}, its shelf was ignored`);
      const shelves = listedShelves.filter((s) => valid.has(s.label) && s.location);
      return shelves.length > 0 ? shelves : undefined;
    };

    const existing = bySku.get(sku.toLowerCase());
    if (!existing) {
      if (!name) {
        errors.push(`Row ${line}: SKU ${sku} is new and has no name, skipped.`);
        return;
      }
      const listed = findListed(categories, category ?? "", subcategory ?? "");
      if (!listed) {
        errors.push(
          `Row ${line}: SKU ${sku} is new and needs a category and subcategory from the list, skipped.`,
        );
        return;
      }
      const barcode = text(row, "barcode");
      const newCartons = typeof cartons === "number" ? cartons : undefined;
      const cartonShelves = shelvesForNewCartons(newCartons);
      actions.push({
        sku,
        kind: "create",
        name,
        unit: text(row, "unit") || "Piece",
        ...(barcode ? { barcode } : {}),
        ...(location && !listedShelves && newCartons === undefined ? { location } : {}),
        ...(cartonShelves ? { cartonShelves } : {}),
        category: listed.category,
        subcategory: listed.subcategory,
        ...(reorder !== null ? { reorder } : {}),
        ...(typeof cartons === "number" ? { cartons } : {}),
        stockChange: quantity ?? 0,
        notes,
      });
      return;
    }

    const action: ImportAction = {
      sku: existing.sku,
      kind: "unchanged",
      productId: existing.id,
      stockChange: 0,
      notes,
    };
    if (name && name !== existing.name) action.name = name;
    if (category !== undefined || subcategory !== undefined) {
      const wanted = [category ?? existing.category, subcategory ?? existing.subcategory] as const;
      const listed = findListed(categories, wanted[0], wanted[1]);
      if (!listed) {
        errors.push(
          `Row ${line}: "${wanted[0] || "?"} › ${wanted[1] || "?"}" is not in the category list, so the category of ${sku} was left as it is.`,
        );
      } else if (
        listed.category !== existing.category ||
        listed.subcategory !== existing.subcategory
      ) {
        action.category = listed.category;
        action.subcategory = listed.subcategory;
      }
    }
    if (reorder !== null && reorder !== existing.reorder_level) action.reorder = reorder;
    if (typeof cartons === "number" && cartons !== existing.product_parts.length) {
      if (existing.product_parts.length > 0) {
        notes.push(`Already split into ${existing.product_parts.length} cartons, left as it is`);
      } else if (existing.stock_base !== 0) {
        notes.push("Cartons can only be set up before any stock is recorded, left as it is");
      } else {
        action.cartons = cartons;
      }
    }
    if (existing.product_parts.length > 0) {
      // Each component carton has its own shelf; the item itself has none.
      if (listedShelves) {
        const changed: { label: string; location: string }[] = [];
        const unknown: string[] = [];
        for (const shelf of listedShelves) {
          const part = existing.product_parts.find((pt) => pt.label === shelf.label);
          if (!part) unknown.push(shelf.label);
          else if (part.shelf_location !== shelf.location) changed.push(shelf);
        }
        if (unknown.length > 0) notes.push(`No carton ${unknown.join(", ")}, its shelf was ignored`);
        if (changed.length > 0) action.cartonShelves = changed;
      } else if (location) {
        const n = existing.product_parts.length;
        notes.push(`Write each carton's shelf as "1/${n}: A1, 2/${n}: B2", shelves left as they are`);
      }
    } else if (action.cartons !== undefined || listedShelves) {
      const shelves = shelvesForNewCartons(action.cartons);
      if (shelves) action.cartonShelves = shelves;
    } else if (location !== undefined && location !== existing.shelf_location) {
      action.location = location;
    }
    if (quantity !== null && quantity !== existing.stock_base) {
      if (existing.product_parts.length > 0) {
        notes.push("Has numbered cartons, so its stock was left as it is");
      } else {
        action.stockChange = quantity - existing.stock_base;
      }
    }
    if (
      action.name !== undefined ||
      action.location !== undefined ||
      action.cartonShelves !== undefined ||
      action.category !== undefined ||
      action.reorder !== undefined ||
      action.cartons !== undefined ||
      action.stockChange !== 0
    ) {
      action.kind = "update";
    }
    actions.push(action);
  });

  return { actions, errors };
}

/** Rebuilds table rows from text fragments of a PDF page, using the header's column positions. */
export function rowsFromPositions(items: { text: string; x: number; y: number }[]): string[][] {
  const lines: { y: number; items: { text: string; x: number }[] }[] = [];
  for (const item of [...items].sort((a, b) => b.y - a.y || a.x - b.x)) {
    if (!item.text.trim()) continue;
    const line = lines.find((l) => Math.abs(l.y - item.y) < 2);
    if (line) line.items.push(item);
    else lines.push({ y: item.y, items: [item] });
  }
  const headerLine = lines.find((l) => l.items.some((i) => i.text.trim().toLowerCase() === "sku"));
  if (!headerLine) return [];
  const starts = headerLine.items.map((i) => i.x).sort((a, b) => a - b);
  const rows: string[][] = [];
  for (const line of lines.slice(lines.indexOf(headerLine))) {
    const cells = starts.map(() => "");
    for (const item of line.items) {
      let col = 0;
      starts.forEach((start, i) => {
        if (start <= item.x + 1.5) col = i;
      });
      cells[col] = `${cells[col] ?? ""} ${item.text}`.trim();
    }
    const previous = rows[rows.length - 1];
    // A wrapped cell continues on the next line, where the first column is empty.
    if (previous && cells[0] === "") {
      cells.forEach((c, i) => {
        if (c) previous[i] = `${previous[i] ?? ""} ${c}`.trim();
      });
    } else {
      rows.push(cells);
    }
  }
  return rows;
}
