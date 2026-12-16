// Item pictures live in the private "product-images" storage bucket; the
// product row keeps only the file's path, and pages show short-lived links.
import { queryOptions } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

const BUCKET = "product-images";
const TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const PICTURE_ACCEPT = Object.keys(TYPES).join(",");
const MAX_BYTES = 5 * 1024 * 1024;
const LINK_SECONDS = 60 * 60;

/** Short-lived links for the given picture paths, keyed by path. */
export const pictureUrlsQuery = (paths: string[]) => {
  const sorted = [...new Set(paths)].sort();
  return queryOptions({
    queryKey: ["pictures", sorted],
    queryFn: async () => {
      if (sorted.length === 0) return {};
      const { data, error } = await supabase.storage.from(BUCKET).createSignedUrls(sorted, LINK_SECONDS);
      if (error) throw error;
      const urls: Record<string, string> = {};
      for (const item of data) if (item.path && item.signedUrl) urls[item.path] = item.signedUrl;
      return urls;
    },
    staleTime: (LINK_SECONDS - 600) * 1000,
  });
};

export async function savePicture(product: { id: string; image_path: string | null }, file: File) {
  const ext = TYPES[file.type];
  if (!ext) throw new Error("Choose a JPG, PNG or WebP picture.");
  if (file.size > MAX_BYTES) throw new Error("The picture is larger than 5 MB. Choose a smaller one.");
  const path = `${product.id}/${crypto.randomUUID()}.${ext}`;
  const upload = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
  if (upload.error) throw upload.error;
  const { error } = await supabase.from("products").update({ image_path: path }).eq("id", product.id);
  if (error) {
    await supabase.storage.from(BUCKET).remove([path]);
    throw error;
  }
  if (product.image_path) await supabase.storage.from(BUCKET).remove([product.image_path]);
}

export async function removePicture(product: { id: string; image_path: string | null }) {
  if (!product.image_path) return;
  const { error } = await supabase.from("products").update({ image_path: null }).eq("id", product.id);
  if (error) throw error;
  await supabase.storage.from(BUCKET).remove([product.image_path]);
}

/** Deletes a picture file whose item is already gone. */
export async function removePictureFile(path: string | null) {
  if (path) await supabase.storage.from(BUCKET).remove([path]);
}
