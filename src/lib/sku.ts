/** Suggest an unused SKU; the database unique constraint remains the final authority. */
export function generateSku(existingSkus: readonly string[]): string {
  const used = new Set(existingSkus.map((sku) => sku.trim().toUpperCase()));
  let number = 1;
  while (used.has(`SKU-${String(number).padStart(6, "0")}`)) number += 1;
  return `SKU-${String(number).padStart(6, "0")}`;
}