import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { shortageText } from "./carton-shortage";
import type { Product } from "./inventory";

/** The shortages the signed-in person has already acknowledged (RLS returns only their own). */
export const cartonAlertAcksQuery = queryOptions({
  queryKey: ["carton-alert-acks"],
  queryFn: async () => {
    const { data, error } = await supabase.from("carton_alert_acks").select("product_id, shortage");
    if (error) throw error;
    return data;
  },
});

export async function acknowledgeShortages(products: Product[]) {
  const { error } = await supabase.from("carton_alert_acks").upsert(
    products.map((p) => ({
      product_id: p.id,
      shortage: shortageText(p.product_parts),
      acknowledged_at: new Date().toISOString(),
    })),
  );
  if (error) throw error;
}
