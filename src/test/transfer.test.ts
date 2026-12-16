import { describe, expect, it } from "vitest";
import type { Product } from "@/lib/inventory";
import { buildTable, filterProducts, planImport, rowsFromPositions } from "@/lib/transfer";

function product(sku: string, name: string, stock: number, location = "", cartons = 0): Product {
  return {
    id: `id-${sku}`,
    sku,
    name,
    description: "",
    reorder_level: 0,
    stock_base: stock,
    shelf_location: location,
    image_path: null,
    category: "",
    subcategory: "",
    created_at: "",
    updated_at: "",
    product_units: [
      { id: `u-${sku}`, product_id: `id-${sku}`, name: "Piece", barcode: null, contains_qty: null, contains_unit_id: null, base_qty: 1, created_at: "" },
    ],
    product_parts: Array.from({ length: cartons }, (_, i) => ({
      id: `p-${sku}-${i}`, product_id: `id-${sku}`, position: i + 1, label: `${i + 1}/${cartons}`, barcode: null, stock, shelf_location: "", created_at: "",
    })),
  };
}

const categories = [
  { id: "c1", name: "Bedroom", subcategories: [{ id: "s1", name: "Beds" }, { id: "s2", name: "Wardrobes" }] },
  { id: "c2", name: "Lighting", subcategories: [{ id: "s3", name: "Lamps" }] },
];

const products = [product("001", "Wardrobe", 4, "A1"), product("002", "Bed", 2, "B2", 4), product("003", "Lamp", 0, "A3")];

describe("export", () => {
  it("exports only the chosen columns, such as name and quantity", () => {
    expect(buildTable(products, ["name", "quantity"])).toEqual([
      ["Name", "Quantity"],
      ["Wardrobe", 4],
      ["Bed", 2],
      ["Lamp", 0],
    ]);
  });

  it("filters by text, shelf location and stock", () => {
    expect(filterProducts(products, { location: "a" }).map((p) => p.sku)).toEqual(["001", "003"]);
    expect(filterProducts(products, { stock: "out" }).map((p) => p.sku)).toEqual(["003"]);
    expect(filterProducts(products, { q: "bed", stock: "in" }).map((p) => p.sku)).toEqual(["002"]);
  });
});

describe("import", () => {
  it("matches by SKU, updates what changed and adds new items", () => {
    const plan = planImport(
      [
        ["SKU", "Name", "Quantity", "Shelf location", "Category", "Subcategory"],
        ["001", "Wardrobe", 10, "C7", "", ""],
        ["003", "Lamp", 0, "A3", "", ""],
        ["900", "Desk", "5", "D1", "Bedroom", "Beds"],
        ["901", "", 1, "", "Bedroom", "Beds"],
      ],
      products,
      categories,
    );
    expect(plan.actions.map((a) => [a.sku, a.kind, a.stockChange])).toEqual([
      ["001", "update", 6],
      ["003", "unchanged", 0],
      ["900", "create", 5],
    ]);
    expect(plan.actions[0]?.location).toBe("C7");
    expect(plan.errors).toHaveLength(1);
  });

  it("leaves the stock of a product with numbered cartons alone", () => {
    const plan = planImport([["SKU", "Quantity"], ["002", 9]], products, categories);
    expect(plan.actions[0]?.stockChange).toBe(0);
    expect(plan.actions[0]?.kind).toBe("unchanged");
  });

  it("exports the set of cartons that makes up an item", () => {
    expect(buildTable(products, ["name", "cartons", "cartonBarcodes"])).toEqual([
      ["Name", "Cartons", "Carton barcodes"],
      ["Wardrobe", 1, ""],
      ["Bed", 4, "1/4: —, 2/4: —, 3/4: —, 4/4: —"],
      ["Lamp", 1, ""],
    ]);
  });

  it("splits a new or empty item into the imported number of cartons", () => {
    const plan = planImport(
      [
        ["SKU", "Name", "Cartons", "Category", "Subcategory"],
        ["900", "Sofa", 3, "Bedroom", "Beds"],
        ["003", "Lamp", "1/2, 2/2", "", ""],
        ["001", "Wardrobe", 2, "", ""],
        ["002", "Bed", 4, "", ""],
        ["002b", "Chair", 1, "Bedroom", "Beds"],
      ],
      products,
      categories,
    );
    expect(plan.actions.map((a) => [a.sku, a.kind, a.cartons])).toEqual([
      ["900", "create", 3],
      ["003", "update", 2],
      ["001", "unchanged", undefined], // already has stock
      ["002", "unchanged", undefined], // already 4 cartons
      ["002b", "create", undefined], // 1 is not a set
    ]);
  });

  it("exports and filters the category and subcategory", () => {
    const list = [
      { ...product("010", "Bed", 1), category: "Bedroom", subcategory: "Beds" },
      product("011", "Lamp", 1),
    ];
    expect(buildTable(list, ["name", "category", "subcategory"])).toEqual([
      ["Name", "Category", "Subcategory"],
      ["Bed", "Bedroom", "Beds"],
      ["Lamp", "", ""],
    ]);
    expect(filterProducts(list, { category: "bedroom" }).map((p) => p.sku)).toEqual(["010"]);
  });

  it("only accepts a category and subcategory pair that is on the list", () => {
    const list = [
      { ...product("010", "Bed", 1), category: "Bedroom", subcategory: "Beds" },
      product("011", "Lamp", 1),
      product("012", "Shelf", 1),
    ];
    const plan = planImport(
      [
        ["SKU", "Category", "Subcategory"],
        ["010", "Bedroom", "Beds"],
        ["011", "lighting", "lamps"], // spelled as the list has it
        ["012", "Lighting", "Beds"], // Beds is not under Lighting
        ["010b", "", "Wardrobes"],
      ],
      list,
      categories,
    );
    expect(plan.actions.map((a) => [a.sku, a.kind, a.category, a.subcategory])).toEqual([
      ["010", "unchanged", undefined, undefined],
      ["011", "update", "Lighting", "Lamps"],
      ["012", "unchanged", undefined, undefined],
    ]);
    expect(plan.errors).toHaveLength(2);
  });

  it("skips a new item that has no category and subcategory from the list", () => {
    const plan = planImport(
      [
        ["SKU", "Name", "Category", "Subcategory"],
        ["900", "Desk", "", ""],
        ["901", "Stool", "Bedroom", ""],
        ["902", "Rug", "Garden", "Chairs"],
        ["903", "Cot", "Bedroom", "Beds"],
      ],
      products,
      categories,
    );
    expect(plan.actions.map((a) => [a.sku, a.kind, a.category, a.subcategory])).toEqual([
      ["903", "create", "Bedroom", "Beds"],
    ]);
    expect(plan.errors).toHaveLength(3);
  });

  it("exports and filters the shelf of each component carton", () => {
    const bed = product("002", "Bed", 2, "", 2);
    bed.product_parts[0]!.shelf_location = "A1";
    expect(buildTable([bed], ["sku", "location"])).toEqual([["SKU", "Shelf location"], ["002", "1/2: A1, 2/2: —"]]);
    expect(filterProducts([bed], { location: "a1" })).toHaveLength(1);
    expect(filterProducts([bed], { location: "z9" })).toHaveLength(0);
  });

  it("imports a shelf for each component carton, not for the product", () => {
    const bed = product("002", "Bed", 2, "", 2);
    bed.product_parts[0]!.shelf_location = "A1";
    const plan = planImport(
      [
        ["SKU", "Name", "Shelf location", "Cartons", "Category", "Subcategory"],
        ["002", "Bed", "1/2: A1, 2/2: Aisle 3, Shelf 2", "", "", ""],
        ["900", "Sofa", "1/3: C1, 3/3: C3", 3, "Bedroom", "Beds"],
        ["001", "Wardrobe", "D4", "", "", ""],
      ],
      [bed, product("001", "Wardrobe", 4, "A1")],
      categories,
    );
    expect(plan.actions.map((a) => [a.sku, a.kind, a.location, a.cartonShelves])).toEqual([
      ["002", "update", undefined, [{ label: "2/2", location: "Aisle 3, Shelf 2" }]],
      ["900", "create", undefined, [{ label: "1/3", location: "C1" }, { label: "3/3", location: "C3" }]],
      ["001", "update", "D4", undefined],
    ]);
    const plain = planImport([["SKU", "Shelf location"], ["002", "B9"]], [bed], categories);
    expect(plain.actions[0]?.kind).toBe("unchanged");
    expect(plain.actions[0]?.notes).toHaveLength(1);
  });

  it("refuses a file without a SKU column", () => {
    expect(planImport([["Name", "Quantity"], ["Bed", 1]], products, categories).actions).toEqual([]);
  });

  it("rebuilds rows from PDF text positions, joining wrapped cells", () => {
    const rows = rowsFromPositions([
      { text: "Stockroom inventory", x: 40, y: 560 },
      { text: "SKU", x: 45, y: 520 },
      { text: "Name", x: 150, y: 520 },
      { text: "Quantity", x: 400, y: 520 },
      { text: "001", x: 45, y: 500 },
      { text: "Very long", x: 150, y: 500 },
      { text: "4", x: 400, y: 500 },
      { text: "wardrobe", x: 150, y: 490 },
    ]);
    expect(rows).toEqual([
      ["SKU", "Name", "Quantity"],
      ["001", "Very long wardrobe", "4"],
    ]);
  });
});
