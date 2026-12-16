type ShelfProduct = { shelf_location: string; product_parts: { label: string; position: number; shelf_location: string }[] };

export function shelfLocationsOf(product: ShelfProduct): string {
  if (product.product_parts.length === 0) return product.shelf_location;
  return [...product.product_parts].sort((a, b) => a.position - b.position)
    .filter((part) => part.shelf_location)
    .map((part) => `${part.label}: ${part.shelf_location}`).join(" · ");
}

/** Shelf text for exports and the sheet: the item's shelf, or every component carton as "1/4: A1, 2/4: —". */
export function exportShelfLocation(product: ShelfProduct): string {
  if (product.product_parts.length === 0) return product.shelf_location;
  return [...product.product_parts].sort((a, b) => a.position - b.position)
    .map((part) => `${part.label}: ${part.shelf_location || "—"}`).join(", ");
}

/** Reads "1/4: A1, 2/4: B2" back into one shelf per carton; null when the text names no carton. */
export function parseCartonShelves(text: string): { label: string; location: string }[] | null {
  const marks = [...text.matchAll(/(\d+)\s*\/\s*(\d+)\s*:/g)];
  if (marks.length === 0) return null;
  return marks.map((mark, i) => {
    const end = marks[i + 1]?.index ?? text.length;
    const raw = text.slice((mark.index ?? 0) + mark[0].length, end).trim().replace(/[,;·]+$/, "").trim();
    return { label: `${mark[1]}/${mark[2]}`, location: raw === "—" || raw === "-" ? "" : raw };
  });
}
