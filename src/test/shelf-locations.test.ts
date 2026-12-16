import { expect, it } from "vitest";
import { shelfLocationsOf } from "@/lib/shelf-locations";

it("uses each component carton's shelf instead of the multi-carton product shelf", () => {
  expect(shelfLocationsOf({ shelf_location: "Old product shelf", product_parts: [
    { label: "2/4", position: 2, shelf_location: "B2" },
    { label: "1/4", position: 1, shelf_location: "A1" },
    { label: "3/4", position: 3, shelf_location: "" },
  ] })).toBe("1/4: A1 · 2/4: B2");
});
it("keeps the product shelf for a single-carton item", () => {
  expect(shelfLocationsOf({ shelf_location: "C3", product_parts: [] })).toBe("C3");
});