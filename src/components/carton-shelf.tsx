import { useT } from "@/lib/i18n";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError, type Part } from "@/lib/inventory";

export function CartonShelf({ part, onSaved }: { part: Part; onSaved: () => Promise<void> }) {
  const t = useT();
  const [location, setLocation] = useState(part.shelf_location);
  const syncSheet = useSheetSync();
  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("product_parts").update({ shelf_location: location.trim() }).eq("id", part.id);
      if (error) throw error;
    },
    onSuccess: async () => { toast.success(t("Shelf saved for carton {label}", { label: part.label })); await onSaved(); syncSheet(); },
    onError: (error) => toast.error(friendlyError(error)),
  });
  return (
    <form className="flex min-w-52 items-center gap-2" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
      <Input aria-label={t("Shelf location for carton {label}", { label: part.label })} placeholder={t("Aisle / Shelf")} value={location} disabled={save.isPending} onChange={(event) => setLocation(event.target.value)} />
      <Button type="submit" variant="outline" size="icon" aria-label={t("Save shelf for carton {label}", { label: part.label })} title={t("Save shelf for carton {label}", { label: part.label })} disabled={save.isPending || location.trim() === part.shelf_location}>
        <Save aria-hidden="true" />
      </Button>
    </form>
  );
}