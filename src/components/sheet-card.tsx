import { useT } from "@/lib/i18n";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ExternalLink, RefreshCw, Sheet } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { syncInventorySheet } from "@/lib/sheets.functions";

const sheetKey = ["settings", "google_sheet_id"];

export function SheetCard() {
  const t = useT();
  const queryClient = useQueryClient();
  const sync = useServerFn(syncInventorySheet);
  const sheet = useQuery({
    queryKey: sheetKey,
    queryFn: async () => {
      const { data, error } = await supabase
        .from("app_settings")
        .select("value")
        .eq("key", "google_sheet_id")
        .maybeSingle();
      if (error) throw error;
      return data?.value ?? null;
    },
  });

  const run = useMutation({
    mutationFn: () => sync({ data: { create: true } }),
    onSuccess: async (result) => {
      if (result.status === "synced") toast.success(t("Google Sheet updated"));
      else toast.error(t("The Google Sheet couldn't be updated. Please try again."));
      await queryClient.invalidateQueries({ queryKey: sheetKey });
    },
    onError: () => toast.error(t("The Google Sheet couldn't be updated. Please try again.")),
  });

  return (
    <section className="rounded-md border bg-card p-5">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-4">
        <div className="min-w-0">
          <h2 className="flex items-center gap-2 text-lg font-semibold">
            <Sheet className="h-5 w-5 shrink-0" aria-hidden="true" />
            Google Sheets
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {sheet.data
              ? t("Your inventory is exported and refreshes after every stock movement.")
              : t("Export your inventory to a Google Sheet. It then refreshes after every stock movement.")}
          </p>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          {sheet.data && (
            <Button asChild variant="outline">
              <a
                href={`https://docs.google.com/spreadsheets/d/${sheet.data}`}
                target="_blank"
                rel="noreferrer"
              >
                <ExternalLink className="h-4 w-4" aria-hidden="true" />
                {t("Open sheet")}
              </a>
            </Button>
          )}
          <Button onClick={() => run.mutate()} disabled={run.isPending || sheet.isPending}>
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {run.isPending ? t("Working…") : sheet.data ? t("Sync now") : t("Export to Google Sheets")}
          </Button>
        </div>
      </div>
    </section>
  );
}
