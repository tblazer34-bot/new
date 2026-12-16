import { describe, expect, it } from "vitest";
import { compareCount } from "@/lib/counts";
import type { Product } from "@/lib/inventory";

function product(id: string, stock: number, cartonStock: number[] = []): Product {
  return {
    id,
    sku: id,
    name: id,
    description: "",
    reorder_level: 0,
    stock_base: stock,
    shelf_location: "",
    image_path: null,
    category: "",
    subcategory: "",
    created_at: "",
    updated_at: "",
    product_units: [],
    product_parts: cartonStock.map((s, i) => ({
      id: `${id}-${i + 1}`,
      product_id: id,
      position: i + 1,
      label: `${i + 1}/${cartonStock.length}`,
      barcode: null,
      stock: s,
      shelf_location: "",
      created_at: "",
    })),
  };
}

describe("yearly count", () => {
  it("leaves an unscanned item's stock unchanged in scanned-only mode", () => {
    const [line] = compareCount([product("lamp", 5)], [], true);
    expect(line?.scanned).toBe(false);
    expect(line?.counted).toBe(5);
    expect(line?.difference).toBe(0);
  });

  it("updates scanned items while retaining unscanned items", () => {
    const lines = compareCount([product("chair", 10), product("lamp", 5)], [{ product_id: "chair", part_id: null, counted: 3 }], true);
    expect(lines.map((line) => line.counted)).toEqual([3, 5]);
    expect(lines.map((line) => line.difference)).toEqual([-7, 0]);
  });

  it("retains unscanned component cartons, even on a partially scanned item", () => {
    const [line] = compareCount([product("bed", 2, [2, 2, 2, 2])], [{ product_id: "bed", part_id: "bed-1", counted: 3 }], true);
    expect(line?.cartons.map((carton) => carton.counted)).toEqual([3, 2, 2, 2]);
    expect(line?.counted).toBe(2);
    expect(line?.difference).toBe(0);
  });

  it("four different cartons assemble two products, not eight measurement units", () => {
    const [line] = compareCount(
      [product("bed", 2, [3, 2, 4, 3])],
      [3, 2, 4, 3].map((counted, index) => ({
        product_id: "bed", part_id: `bed-${index + 1}`, counted,
      })),
    );
    expect(line?.counted).toBe(2);
    expect(line?.difference).toBe(0);
    expect(line?.cartons).toHaveLength(4);
  });

  it("adds up scans and shows the difference from the stock on record", () => {
    const [line] = compareCount(
      [product("chair", 100)],
      [
        { product_id: "chair", part_id: null, counted: 72 },
        { product_id: "chair", part_id: null, counted: 12 },
      ],
    );
    expect(line?.counted).toBe(84);
    expect(line?.difference).toBe(-16);
  });

  it("counts an unscanned product as zero", () => {
    const [line] = compareCount([product("lamp", 5)], []);
    expect(line?.scanned).toBe(false);
    expect(line?.counted).toBe(0);
    expect(line?.difference).toBe(-5);
  });

  it("counts a 4-carton bed as complete only when every carton was scanned", () => {
    const [line] = compareCount(
      [product("bed", 2, [2, 2, 2, 2])],
      [
        { product_id: "bed", part_id: "bed-1", counted: 3 },
        { product_id: "bed", part_id: "bed-2", counted: 3 },
        { product_id: "bed", part_id: "bed-3", counted: 2 },
      ],
    );
    expect(line?.cartons.map((c) => c.counted)).toEqual([3, 3, 2, 0]);
    expect(line?.counted).toBe(0);
  });
});
