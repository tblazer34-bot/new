import { describe, expect, it } from "vitest";
import { breakdown, formatBreakdown, formatProductStock, smallestUnitsIn, toSmallest } from "@/lib/units";

const links = [
  { id: "piece", contains_qty: null, contains_unit_id: null },
  { id: "carton", contains_qty: 12, contains_unit_id: "piece" },
  { id: "master", contains_qty: 6, contains_unit_id: "carton" },
];
const sized = [
  { id: "piece", name: "Piece", base_qty: 1 },
  { id: "carton", name: "Carton", base_qty: 12 },
  { id: "master", name: "Master carton", base_qty: 72 },
];

describe("unit conversions", () => {
  it("keeps four distinct component cartons separate from measurement conversions", () => {
    expect(formatProductStock(2, sized, 4)).toBe("2 complete products");
    expect(toSmallest(2, { base_qty: 1 })).toBe(2);
  });

  it("links small cartons to a larger master unit", () => {
    expect(smallestUnitsIn("piece", links)).toBe(1);
    expect(smallestUnitsIn("carton", links)).toBe(12);
    expect(smallestUnitsIn("master", links)).toBe(72);
  });

  it("converts a movement quantity into smallest units", () => {
    expect(toSmallest(2, { base_qty: 72 })).toBe(144);
  });

  it("splits stock into master cartons, cartons and pieces", () => {
    expect(breakdown(150, sized).map((p) => p.qty)).toEqual([2, 0, 6]);
    expect(formatBreakdown(150, sized)).toBe("2 Master carton + 6 Piece");
    expect(formatBreakdown(0, sized)).toBe("0");
  });
});
