<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Shelf editing uses `product_parts.shelf_location` per component carton; single-carton items use `products.shelf_location`. Use `shelfLocationsOf` for product-list display/search, and `exportShelfLocation`/`parseCartonShelves` (`1/4: A1, 2/4: B2`) for the sheet, export and import. Why: one product's cartons can occupy different shelves.
- Movement searches apply local-date bounds and matching product SKU/barcodes before the 200-row limit; keep pure search rules in `src/lib/movement-search.ts`. Why: older matching history must remain searchable.
- Inventory data is read and written from the browser with the Supabase client under RLS (`src/lib/inventory.ts`); server functions only where a secret is needed (Google Sheets). Why: every approved staff member shares the same data, so RLS is the whole access rule.
- Stock on hand (`products.stock_base`, in smallest units) changes only through the `stock_movements` insert trigger; never write it from app code. Why: keeps history and totals consistent and blocks negative stock.
- Unit sizes (`product_units.base_qty`) are computed by database triggers from `contains_qty`/`contains_unit_id`; `src/lib/units.ts` mirrors the maths for display only.
- Store distinct assembly cartons in `product_parts`, never as conversion links in `product_units`; unsplit products have one carton. For component products, `products.stock_base` is complete products (minimum component stock), set by the movement trigger; a null `part_id` moves all components. Why: components assemble a product rather than multiply its quantity.
- Barcodes are unique across `product_units` and `product_parts`; new ones come from the `generate_barcode` database function, and labels render as Code 128 (`src/components/barcode-image.tsx`).
- Google Sheets export is one auth-protected server function (`src/lib/sheets.functions.ts`) that rewrites the whole sheet through the connector gateway; the sheet id lives in `app_settings`. Call `useSheetSync()` after anything that changes stock. Why: a full rewrite keeps the sheet correct without tracking deltas.
- Stock counts: scans use `record_count_scan`; finishing uses `complete_stock_count` and correction movements. Persist `stock_counts.scanned_only`: skip unscanned products and component cartons when true, otherwise zero them; mirror this in `compareCount`. Only one count may be unfinished. Why: preview and saved stock must agree after pause/resume.
- Export/import: pure rules (columns, filters, import plan matched by SKU, PDF row rebuilding) in `src/lib/transfer.ts`; browser file libraries load on demand in `src/lib/transfer-files.ts`. Imported quantities change stock only through correction movements. Why: keeps the movement history as the single source of stock.
- Signed-in pages live under `src/routes/_authenticated/` (client-only gate in `route.tsx`); `/` and `/auth` are public.
- Schema changes go through the migration tool (files land in `drizzle/migrations/`).
- Access: `public.user_roles` (`staff`, `admin`) checked with `has_role()`; every table policy, storage policy and SECURITY DEFINER function requires `staff`. New sign-ups have no role until an admin approves them on `/team` (`list_team`, `set_user_role`; nobody can change their own role, so an admin always remains). Why: sign-up is open, so being signed in must not be enough to reach the stock.
- Item pictures: private `product-images` bucket, path kept in `products.image_path`, shown through signed links (`src/lib/pictures.ts`). Why: pictures are staff-only like the rest of the stock.
- Category list: `public.categories` (two levels via `parent_id`), readable by staff, writable by admins only (RLS). `products.category`/`products.subcategory` hold the names; a database trigger requires a listed pair whenever they are set or changed (a new row may start empty because `create_product` inserts first), renames cascade to items, and used entries cannot be deleted. Pure rule in `src/lib/category-list.ts`, queries in `src/lib/categories.ts`, pickers in `src/components/category-fields.tsx`.
- A component carton is "short" when its stock is below the fullest carton of the same product; the rule lives in `src/lib/carton-shortage.ts` and is shared by the item page, list, dashboard and the sheet. Why: one definition keeps the app and the sheet in agreement.
- The admin dashboard alert is acknowledged per person in `carton_alert_acks` (user, product, acknowledged shortage text); `unacknowledgedShortages` shows a product again when its shortage text differs. Why: a new or changed shortage must not stay hidden behind an old acknowledgement.
- App language: wrap shown text in `t("English text")` from `useT()` (`tNow` outside components); Arabic lives in `src/lib/i18n-ar.ts`, checked by `src/test/i18n.test.ts`. Stored/exported text stays English; pure helpers take an optional `tr` (default `english`). Why: import, the sheet and acknowledgements compare English text.
- RTL: use `ms-`/`me-`/`text-start`; `rtl:rotate-180` on arrows.
- `/categories` and `/team` are reached via `SettingsTabs` on `/settings`, not the main menu.
