import { useT } from "@/lib/i18n";
import { useRef } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { ImagePlus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { friendlyError, type Product } from "@/lib/inventory";
import { PICTURE_ACCEPT, pictureUrlsQuery, removePicture, savePicture } from "@/lib/pictures";

/** The item's picture with controls to add, change or remove it. */
export function ProductPicture({ product, onSaved }: { product: Product; onSaved: () => Promise<void> }) {
  const t = useT();
  const input = useRef<HTMLInputElement>(null);
  const path = product.image_path;
  const { data: urls } = useQuery(pictureUrlsQuery(path ? [path] : []));
  const url = path ? urls?.[path] : undefined;

  const save = useMutation({
    mutationFn: (file: File) => savePicture(product, file),
    onSuccess: async () => {
      toast.success(t("Picture saved"));
      await onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const remove = useMutation({
    mutationFn: () => removePicture(product),
    onSuccess: async () => {
      toast.success(t("Picture removed"));
      await onSaved();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  const busy = save.isPending || remove.isPending;

  return (
    <section className="rounded-md border bg-card p-5">
      <h2 className="text-xs uppercase tracking-wide text-muted-foreground">{t("Picture")}</h2>
      <div className="mt-3 flex flex-wrap items-end gap-4">
        <div className="flex h-40 w-40 shrink-0 items-center justify-center overflow-hidden rounded-md border bg-muted">
          {url ? (
            <img
              src={url}
              alt={t("Picture of {name}", { name: product.name })}
              width={160}
              height={160}
              className="h-full w-full object-cover"
            />
          ) : (
            <span className="px-3 text-center text-sm text-muted-foreground">
              {path ? t("Loading…") : t("No picture yet")}
            </span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <input
            ref={input}
            type="file"
            accept={PICTURE_ACCEPT}
            aria-label={t("Picture file")}
            className="sr-only"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) save.mutate(file);
            }}
          />
          <Button variant="secondary" size="sm" disabled={busy} onClick={() => input.current?.click()}>
            <ImagePlus className="h-4 w-4" aria-hidden="true" />
            {save.isPending ? t("Uploading…") : path ? t("Change picture") : t("Add picture")}
          </Button>
          {path && (
            <Button variant="outline" size="sm" disabled={busy} onClick={() => remove.mutate()}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              {t("Remove picture")}
            </Button>
          )}
        </div>
      </div>
    </section>
  );
}
