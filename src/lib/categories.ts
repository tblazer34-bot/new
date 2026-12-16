import { tNow } from "./i18n";
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { buildCategoryList } from "./category-list";

/** The list every item's category and subcategory must come from. Only admins can change it (RLS). */
export const categoriesQuery = queryOptions({
  queryKey: ["categories"],
  queryFn: async () => {
    const { data, error } = await supabase.from("categories").select("id, name, parent_id");
    if (error) throw error;
    return buildCategoryList(data);
  },
});

export async function addCategory(name: string, parentId: string | null) {
  const { error } = await supabase.from("categories").insert({ name: name.trim(), parent_id: parentId });
  if (error) throw error;
}

/** The database also renames it on every item that uses it. */
export async function renameCategory(id: string, name: string) {
  const { error } = await supabase.from("categories").update({ name: name.trim() }).eq("id", id);
  if (error) throw error;
}

/** Refused by the database while items still use the entry. */
export async function deleteCategory(id: string) {
  const { error } = await supabase.from("categories").delete().eq("id", id);
  if (error) throw error;
}

export function categoryError(error: unknown): string {
  const e = error as { code?: string; message?: string } | null;
  if (e?.code === "23505") return tNow("That name is already in the list.");
  if (e?.code === "42501") return tNow("Only admins can change the category list.");
  return tNow(e?.message ?? "Something went wrong. Please try again.");
}
