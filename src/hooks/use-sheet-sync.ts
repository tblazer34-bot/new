import { tNow } from "@/lib/i18n";
import { useCallback } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { syncInventorySheet } from "@/lib/sheets.functions";

/** Refreshes the Google Sheet in the background after stock changes, if one is set up. */
export function useSheetSync() {
  const sync = useServerFn(syncInventorySheet);
  return useCallback(() => {
    sync({ data: { create: false } }).then(
      (result) => {
        if (result.status === "failed") toast.error(tNow("The Google Sheet couldn't be updated."));
      },
      () => toast.error(tNow("The Google Sheet couldn't be updated.")),
    );
  }, [sync]);
}
