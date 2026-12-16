import { describe, expect, it } from "vitest";
import { generateSku } from "@/lib/sku";

describe("SKU generation", () => {
  it("generates a SKU for the first product", () => {
    expect(generateSku([])).toBe("SKU-000001");
  });

  it("skips existing SKUs, regardless of case or surrounding spaces", () => {
    expect(generateSku(["SKU-000001", " sku-000002 ", "BED-1"])).toBe("SKU-000003");
  });

  it("can generate a different suggestion when the current field is excluded too", () => {
    const current = generateSku(["SKU-000001"]);
    expect(generateSku(["SKU-000001", current])).toBe("SKU-000003");
  });
});