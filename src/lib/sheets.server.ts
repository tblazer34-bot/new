import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";
import { shortageText } from "./carton-shortage";
import { exportShelfLocation } from "./shelf-locations";
import { formatBreakdown } from "./units";

const SHEETS_API = "https://sheets.googleapis.com/v4";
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

// --- Google service-account authentication (works on Cloudflare Workers, no extra packages) ---
let cachedToken: { value: string; expiresAt: number } | undefined;

function base64Url(input: ArrayBuffer | string): string {
  const bytes = typeof input === "string" ? new TextEncoder().encode(input) : new Uint8Array(input);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function googleAccessToken(): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (cachedToken && cachedToken.expiresAt - 60 > now) return cachedToken.value;

  const email = process.env["GOOGLE_SERVICE_ACCOUNT_EMAIL"];
  const privateKey = process.env["GOOGLE_PRIVATE_KEY"]?.replace(/\\n/g, "\n");
  if (!email || !privateKey) throw new Error("Google Sheets is not connected");

  const pem = privateKey
    .replace("-----BEGIN PRIVATE KEY-----", "")
    .replace("-----END PRIVATE KEY-----", "")
    .replace(/\s+/g, "");
  const der = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey(
    "pkcs8",
    der,
    { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" },
    false,
    ["sign"],
  );

  const header = base64Url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = base64Url(
    JSON.stringify({
      iss: email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: now,
      exp: now + 3600,
    }),
  );
  const signature = await crypto.subtle.sign(
    "RSASSA-PKCS1-v1_5",
    key,
    new TextEncoder().encode(`${header}.${claims}`),
  );
  const assertion = `${header}.${claims}.${base64Url(signature)}`;

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }),
  });
  if (!response.ok) {
    const text = await response.text();
    console.error(`Google token request failed [${response.status}]: ${text}`);
    throw new SheetsError(response.status, text);
  }
  const json = (await response.json()) as { access_token: string; expires_in: number };
  cachedToken = { value: json.access_token, expiresAt: now + json.expires_in };
  return json.access_token;
}

async function sheets<T>(path: string, body: unknown): Promise<T> {
  const token = await googleAccessToken();
  const response = await fetch(`${SHEETS_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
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
export async function syncInventoryToSheet(supabase: Db, _create: boolean): Promise<SheetSyncResult> {
  // The sheet is a normal Google Sheet you own, shared with the service account (Editor).
  // Its ID is set once as the GOOGLE_SHEET_ID environment variable. It needs two tabs: "Inventory" and "Movements".
  const id = process.env["GOOGLE_SHEET_ID"];
  if (!id) return { status: "not_set_up" };
  const [inventory, movements] = await Promise.all([inventoryRows(supabase), movementRows(supabase)]);
  await write(id, inventory, movements);
  return { status: "synced", url: `https://docs.google.com/spreadsheets/d/${id}` };
}
