import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { shortageText } from "./carton-shortage";
import { exportShelfLocation } from "./shelf-locations";
import { formatBreakdown } from "./units";

const GATEWAY = "https://connector-gateway.lovable.dev/google_sheets/v4";
const SETTING_KEY = "google_sheet_id";
const PAGE = 1000;

type Db = SupabaseClient<Database>;

class SheetsError extends Error {
  constructor(
    public status: number,
    body: string,
  ) {
    super(`Google Sheets request failed [${status}]: ${body}`);
  }
}

async function sheets<T>(path: string, body: unknown): Promise<T> {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const connectionKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovableKey || !connectionKey) throw new Error("Google Sheets is not connected");
  const response = await fetch(`${GATEWAY}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${lovableKey}`,
      "X-Connection-Api-Key": connectionKey,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error(`Google Sheets request failed [${response.status}]: ${text}`);
    throw new SheetsError(response.status, text);
  }
  return (await response.json()) as T;
}

async function createSpreadsheet(supabase: Db): Promise<string> {
  const created = await sheets<{ spreadsheetId: string }>("/spreadsheets", {
    properties: { title: "Stockroom inventory" },
    sheets: [{ properties: { title: "Inventory" } }, { properties: { title: "Movements" } }],
  });
  const { error } = await supabase
    .from("app_settings")
    .upsert({ key: SETTING_KEY, value: created.spreadsheetId, updated_at: new Date().toISOString() });
  if (error) throw error;
  return created.spreadsheetId;
}

async function inventoryRows(supabase: Db): Promise<(string | number)[][]> {
  const rows: (string | number)[][] = [
    ["SKU", "Product", "Category", "Subcategory", "In stock", "Unit", "Breakdown", "Cartons in stock", "Missing or short cartons", "Shelf location", "Low-stock level", "Status"],
  ];
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase
      .from("products")
      .select("*, product_units(*), product_parts(*)")
      .order("name")
      .order("id")
      .range(from, from + PAGE - 1);
    if (error) throw error;
    for (const p of data) {
      const smallest = p.product_units.find((u) => u.contains_unit_id === null);
      const parts = [...p.product_parts].sort((a, b) => a.position - b.position);
      const shortage = shortageText(parts);
      const low = p.reorder_level > 0 && p.stock_base <= p.reorder_level;
      rows.push([
        p.sku,
        p.name,
        p.category,
        p.subcategory,
        p.stock_base,
        parts.length > 0 ? `${smallest?.name ?? ""} (complete sets)` : (smallest?.name ?? ""),
        formatBreakdown(p.stock_base, p.product_units),
        parts.map((part) => `${part.label}: ${part.stock}`).join(", "),
        shortage,
        exportShelfLocation(p),
        p.reorder_level,
        [low ? "Low" : "", shortage ? "Incomplete set" : ""].filter(Boolean).join(", ") || "OK",
      ]);
    }
    if (data.length < PAGE) return rows;
  }
}

async function movementRows(supabase: Db): Promise<(string | number)[][]> {
  const { data, error } = await supabase
    .from("stock_movements")
    .select("*, products(name, sku), product_units(name), product_parts(label)")
    .order("created_at", { ascending: false })
    .limit(PAGE);
  if (error) throw error;
  return [
    ["Date", "SKU", "Product", "Type", "Quantity", "Unit", "Carton", "Reason", "Note"],
    ...data.map((m) => [
      m.created_at,
      m.products.sku,
      m.products.name,
      m.direction === "in" ? "Stock in" : "Stock out",
      m.quantity,
      m.product_units.name,
      m.product_parts?.label ?? "",
      m.reason,
      m.note,
    ]),
  ];
}

async function write(id: string, inventory: unknown[][], movements: unknown[][]) {
  await sheets(`/spreadsheets/${id}/values:batchClear`, {
    ranges: ["Inventory!A:Z", "Movements!A:Z"],
  });
  await sheets(`/spreadsheets/${id}/values:batchUpdate`, {
    valueInputOption: "RAW",
    data: [
      { range: "Inventory!A1", values: inventory },
      { range: "Movements!A1", values: movements },
    ],
  });
}

export type SheetSyncResult = { status: "synced"; url: string } | { status: "not_set_up" };

/** Rewrites the Google Sheet with the current inventory and the latest movements. */
export async function syncInventoryToSheet(supabase: Db, create: boolean): Promise<SheetSyncResult> {
  const setting = await supabase
    .from("app_settings")
    .select("value")
    .eq("key", SETTING_KEY)
    .maybeSingle();
  if (setting.error) throw setting.error;
  let id = setting.data?.value;
  if (!id) {
    if (!create) return { status: "not_set_up" };
    id = await createSpreadsheet(supabase);
  }
  const [inventory, movements] = await Promise.all([inventoryRows(supabase), movementRows(supabase)]);
  try {
    await write(id, inventory, movements);
  } catch (error) {
    // The sheet was deleted in Google: start a fresh one when the user asked for an export.
    if (!(error instanceof SheetsError) || error.status !== 404 || !create) throw error;
    id = await createSpreadsheet(supabase);
    await write(id, inventory, movements);
  }
  return { status: "synced", url: `https://docs.google.com/spreadsheets/d/${id}` };
}
