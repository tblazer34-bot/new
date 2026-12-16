import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { syncInventoryToSheet } from "./sheets.server";

/** `create: true` makes the Google Sheet on first export; `false` only refreshes an existing one. */
export const syncInventorySheet = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ create: z.boolean() }).parse(d))
  .handler(async ({ data, context }) => {
    try {
      return await syncInventoryToSheet(context.supabase, data.create);
    } catch (error) {
      console.error("Google Sheet sync failed", error);
      return { status: "failed" as const };
    }
  });
