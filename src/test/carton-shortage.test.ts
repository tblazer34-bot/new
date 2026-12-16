import { expect, it } from "vitest";
import { cartonShortages, shortageText } from "@/lib/carton-shortage";

const parts = (stocks: number[]) =>
  stocks.map((stock, i) => ({ label: `${i + 1}/${stocks.length}`, position: i + 1, stock }));

it("marks a carton that is missing and one that is fewer than the others", () => {
  expect(cartonShortages(parts([3, 0, 2, 3]))).toEqual([
    { label: "2/4", short: 3, missing: true },
    { label: "3/4", short: 1, missing: false },
  ]);
  expect(shortageText(parts([3, 0, 2, 3]))).toBe("2/4: Missing (3 needed), 3/4: Short by 1");
});

it("marks nothing when every carton has the same stock, or the item has one carton", () => {
  expect(cartonShortages(parts([2, 2, 2, 2]))).toEqual([]);
  expect(cartonShortages(parts([0, 0]))).toEqual([]);
  expect(shortageText([])).toBe("");
});

import { unacknowledgedShortages } from "@/lib/carton-shortage";

it("hides an acknowledged shortage and shows it again when it changes or a new one appears", () => {
  const bed = { id: "bed", product_parts: parts([3, 2, 3]) };
  const sofa = { id: "sofa", product_parts: parts([1, 0]) };
  const even = { id: "even", product_parts: parts([2, 2]) };
  expect(unacknowledgedShortages([bed, sofa, even], []).map((p) => p.id)).toEqual(["bed", "sofa"]);
  const acks = [
    { product_id: "bed", shortage: "2/3: Short by 1" },
    { product_id: "sofa", shortage: "2/2: Missing (1 needed)" },
  ];
  expect(unacknowledgedShortages([bed, sofa, even], acks)).toEqual([]);
  const worse = { id: "bed", product_parts: parts([3, 1, 3]) };
  expect(unacknowledgedShortages([worse, sofa], acks).map((p) => p.id)).toEqual(["bed"]);
});
