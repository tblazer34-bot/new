import { describe, expect, it } from "vitest";
import { matchesMovementProduct, movementDateRange, validateMovementFilters } from "@/lib/movement-search";

const product = { sku: "BED-104", product_units: [{ barcode: "2001234567890" }], product_parts: [{ barcode: "2009876543210" }] };

describe("stock movement search", () => {
  it("matches SKU case-insensitively and partially", () => {
    expect(matchesMovementProduct(product, { sku: " bed-10 " })).toBe(true);
    expect(matchesMovementProduct(product, { sku: "CHAIR" })).toBe(false);
  });
  it("matches both product and component carton barcodes", () => {
    expect(matchesMovementProduct(product, { barcode: "2001234567890" })).toBe(true);
    expect(matchesMovementProduct(product, { barcode: "2009876543210" })).toBe(true);
    expect(matchesMovementProduct(product, { barcode: "999999" })).toBe(false);
  });
  it("combines SKU and barcode filters", () => {
    expect(matchesMovementProduct(product, { sku: "BED", barcode: "200987" })).toBe(true);
    expect(matchesMovementProduct(product, { sku: "CHAIR", barcode: "200987" })).toBe(false);
  });
  it("covers the chosen local calendar date, excluding the following date", () => {
    const range = movementDateRange("2026-12-09");
    expect(new Date(range.start).getTime()).toBe(new Date(2026, 11, 9).getTime());
    expect(new Date(range.end).getTime()).toBe(new Date(2026, 11, 10).getTime());
  });
  it("ignores invalid dates and trims search values", () => {
    expect(validateMovementFilters({ date: "2026-02-30", sku: " BED ", barcode: "" })).toEqual({ sku: "BED" });
  });
});