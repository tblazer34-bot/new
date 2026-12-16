import { useT } from "@/lib/i18n";
import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import { supabase } from "@/integrations/supabase/client";
import { friendlyError, sortParts, type Product } from "@/lib/inventory";
import { formatQty, sortUnits, toSmallest } from "@/lib/units";

const REASONS = {
  in: ["Purchase", "Customer return", "Correction"],
  out: ["Sale", "Damaged", "Correction"],
} as const;

export const selectClass =
  "h-9 w-full rounded-md border border-input bg-card px-3 text-sm focus-visible:outline-hidden focus-visible:ring-2 focus-visible:ring-ring";

export function MovementForm({
  product,
  defaultUnitId,
  defaultPartId,
}: {
  product: Product;
  defaultUnitId?: string;
  defaultPartId?: string;
}) {
  const t = useT();
  const queryClient = useQueryClient();
  const syncSheet = useSheetSync();
  const units = sortUnits(product.product_units);
  const smallest = units[units.length - 1];
  const [direction, setDirection] = useState<"in" | "out">("in");
  const parts = sortParts(product.product_parts);
  // "" means the complete set of cartons.
  const [partId, setPartId] = useState(defaultPartId ?? "");
  const [chosenUnitId, setUnitId] = useState(defaultUnitId ?? smallest?.id ?? "");
  // A single carton is always counted one by one.
  const unitId = partId ? (smallest?.id ?? "") : chosenUnitId;
  const [quantity, setQuantity] = useState("1");
  const [reason, setReason] = useState<string>(REASONS.in[0]);
  const [note, setNote] = useState("");

  const unit = units.find((u) => u.id === unitId);
  const qty = Number(quantity);
  const valid = unit !== undefined && Number.isFinite(qty) && qty > 0;

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("stock_movements").insert({
        product_id: product.id,
        unit_id: unitId,
        part_id: partId || null,
        direction,
        quantity: qty,
        reason,
        note: note.trim(),
      });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(direction === "in" ? t("Stock added") : t("Stock removed"));
      setQuantity("1");
      setNote("");
      syncSheet();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
      ]);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save.mutate();
      }}
    >
      <div className="grid grid-cols-2 gap-2" role="group" aria-label={t("Movement type")}>
        {(["in", "out"] as const).map((d) => (
          <Button
            key={d}
            type="button"
            variant={direction === d ? "default" : "outline"}
            aria-pressed={direction === d}
            onClick={() => {
              setDirection(d);
              setReason(REASONS[d][0]);
            }}
          >
            {d === "in" ? t("Stock in") : t("Stock out")}
          </Button>
        ))}
      </div>
      {parts.length > 0 && (
        <div className="space-y-1.5">
          <Label htmlFor="mv-part">{t("Product or component carton")}</Label>
          <select
            id="mv-part"
            className={selectClass}
            value={partId}
            onChange={(e) => setPartId(e.target.value)}
          >
            <option value="">{t("Complete product (all {n} cartons)", { n: parts.length })}</option>
            {parts.map((p) => (
              <option key={p.id} value={p.id}>
                {t("Carton {label}", { label: p.label })}
              </option>
            ))}
          </select>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="mv-qty">{partId ? t("Component carton quantity") : t("Quantity")}</Label>
          <Input
            id="mv-qty"
            type="number"
            inputMode="decimal"
            min="0"
            step="any"
            required
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        {partId ? (
          <div className="space-y-1.5">
            <Label htmlFor="mv-component">{t("Component carton")}</Label>
            <Input id="mv-component" readOnly value={t("Carton {label}", { label: parts.find((p) => p.id === partId)?.label ?? "" })} />
          </div>
        ) : <div className="space-y-1.5">
          <Label htmlFor="mv-unit">{t("Unit")}</Label>
          <select
            id="mv-unit"
            className={selectClass}
            value={unitId}
            disabled={partId !== ""}
            onChange={(e) => setUnitId(e.target.value)}
          >
            {units.map((u) => (
              <option key={u.id} value={u.id}>
                {parts.length > 0 && u.contains_unit_id === null ? t("Complete product") : t(u.name)}
              </option>
            ))}
          </select>
        </div>}
      </div>
      {valid && smallest && unit.id !== smallest.id && (
        <p className="rounded-md bg-accent px-3 py-2 font-mono text-sm" data-testid="conversion">
          {formatQty(qty)} {t(unit.name)} = {formatQty(toSmallest(qty, unit))} {t(smallest.name)}
        </p>
      )}
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label htmlFor="mv-reason">{t("Reason")}</Label>
          <select
            id="mv-reason"
            className={selectClass}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
          >
            {REASONS[direction].map((r) => (
              <option key={r} value={r}>{t(r)}</option>
            ))}
          </select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="mv-note">{t("Note (optional)")}</Label>
          <Input id="mv-note" value={note} onChange={(e) => setNote(e.target.value)} />
        </div>
      </div>
      <Button type="submit" className="w-full" disabled={!valid || save.isPending}>
        {save.isPending ? t("Saving…") : t("Record movement")}
      </Button>
    </form>
  );
}
