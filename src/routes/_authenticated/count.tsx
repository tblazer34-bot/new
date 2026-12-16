import { formatDate, useT } from "@/lib/i18n";
import { useRef, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Camera, CameraOff, Pause, Play, Undo2 } from "lucide-react";
import { toast } from "sonner";
import { BarcodeScanner } from "@/components/barcode-scanner";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import { supabase } from "@/integrations/supabase/client";
import {
  compareCount,
  countsQuery,
  countTotalsQuery,
  recentScansQuery,
  type StockCount,
} from "@/lib/counts";
import { friendlyError, productsQuery } from "@/lib/inventory";
import { formatBreakdown, formatQty } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/count")({
  head: () => ({ meta: [{"title": "Stock count \u2014 Stockroom"}, {"name": "description", "content": "Count Stockroom products and component cartons by barcode, with pause and resume."}, {"property": "og:title", "content": "Stock count \u2014 Stockroom"}, {"property": "og:description", "content": "Count Stockroom products and component cartons by barcode, with pause and resume."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(countsQuery),
      context.queryClient.ensureQueryData(productsQuery),
    ]),
  component: CountPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function CountPage() {
  const t = useT();
  const { data: counts } = useSuspenseQuery(countsQuery);
  const active = counts.find((c) => c.status !== "completed");
  const finished = counts.filter((c) => c.status === "completed");

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-3xl font-bold">{t("Stock count")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Count everything by scanning. Every scan is saved straight away, so you can pause and carry on another day.")}
        </p>
      </div>
      {active ? <ActiveCount count={active} /> : <StartCount />}
      {finished.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">{t("Finished counts")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {finished.map((c) => (
              <li key={c.id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3">
                <span className="truncate font-medium">{c.name}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {formatDate(new Date(c.started_at), "d MMM yyyy")}
                  {c.completed_at && ` – ${formatDate(new Date(c.completed_at), "d MMM yyyy")}`}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function StartCount() {
  const t = useT();
  const queryClient = useQueryClient();
  const [name, setName] = useState(() => t("Inventory {year}", { year: new Date().getFullYear() }));
  const [scannedOnly, setScannedOnly] = useState(true);
  const start = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from("stock_counts").insert({ name: name.trim(), scanned_only: scannedOnly });
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(t("Count started"));
      await queryClient.invalidateQueries({ queryKey: ["counts"] });
    },
    onError: (e) => toast.error(friendlyError(e)),
  });
  return (
    <form
      className="space-y-4 rounded-md border bg-card p-5"
      onSubmit={(e) => {
        e.preventDefault();
        start.mutate();
      }}
    >
      <h2 className="text-lg font-semibold">{t("Start a count")}</h2>
      <p className="text-sm text-muted-foreground">
        {t("Stock on record doesn't change while you count. When you finish, stock is set to what was scanned.")}
      </p>
      <div className="flex items-center gap-2">
        <Checkbox id="start-scanned-only" checked={scannedOnly} disabled={start.isPending} onCheckedChange={(checked) => setScannedOnly(checked === true)} />
        <Label htmlFor="start-scanned-only">{t("Scanned items only")}</Label>
      </div>
      <p className="text-sm text-muted-foreground">
        {scannedOnly ? t("Unscanned items and component cartons keep their current stock.") : t("Full count: unscanned items and component cartons will be set to zero.")}
      </p>
      <div className="flex flex-wrap items-end gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          <Label htmlFor="count-name">{t("Name of this count")}</Label>
          <Input id="count-name" required value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <Button type="submit" disabled={start.isPending}>
          {start.isPending ? t("Starting…") : t("Start count")}
        </Button>
      </div>
    </form>
  );
}

function ActiveCount({ count }: { count: StockCount }) {
  const t = useT();
  const queryClient = useQueryClient();
  const syncSheet = useSheetSync();
  const { data: products } = useSuspenseQuery(productsQuery);
  const totals = useQuery(countTotalsQuery(count.id));
  const lines = compareCount(products, totals.data ?? [], count.scanned_only);
  const scannedCount = lines.filter((l) => l.scanned).length;
  const notScanned = lines.length - scannedCount;
  const paused = count.status === "paused";

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["counts"] });

  const setMode = useMutation({
    mutationFn: async (scannedOnly: boolean) => {
      const { error } = await supabase.from("stock_counts").update({ scanned_only: scannedOnly }).eq("id", count.id);
      if (error) throw error;
    },
    onSuccess: refresh,
    onError: (error) => toast.error(friendlyError(error)),
  });

  const setStatus = useMutation({
    mutationFn: async (status: "open" | "paused") => {
      const { error } = await supabase.from("stock_counts").update({ status }).eq("id", count.id);
      if (error) throw error;
      return status;
    },
    onSuccess: async (status) => {
      toast.success(status === "paused" ? t("Count paused — your scans are saved") : t("Count continued"));
      await refresh();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  const finish = useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.rpc("complete_stock_count", { _count_id: count.id });
      if (error) throw error;
      return data;
    },
    onSuccess: async (changes) => {
      toast.success(t("Count finished — stock corrections recorded: {n}", { n: changes }));
      syncSheet();
      await Promise.all([
        refresh(),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
        queryClient.invalidateQueries({ queryKey: ["movements"] }),
      ]);
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  return (
    <div className="space-y-6">
      <section className="rounded-md border bg-card p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl font-semibold">{count.name}</h2>
              <Badge variant={paused ? "secondary" : "default"}>
                {paused ? t("Paused") : t("In progress")}
              </Badge>
              <Badge variant="outline">{count.scanned_only ? t("Scanned items only") : t("Full count")}</Badge>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">
              {t("Started {date}", { date: formatDate(new Date(count.started_at), "d MMM yyyy") })} ·{" "}
              <span data-testid="count-progress">
                {t("{done} of {total} products scanned", { done: scannedCount, total: lines.length })}
              </span>
            </p>
          </div>
          <Button
            variant="outline"
            disabled={setStatus.isPending}
            onClick={() => setStatus.mutate(paused ? "open" : "paused")}
          >
            {paused ? (
              <Play className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Pause className="h-4 w-4" aria-hidden="true" />
            )}
            {paused ? t("Continue count") : t("Pause count")}
          </Button>
        </div>
        {paused ? (
          <p className="mt-4 rounded-md bg-accent px-3 py-2 text-sm">
            {t("This count is paused and everything scanned so far is saved. Press \"Continue count\" when you're ready to scan again.")}
          </p>
        ) : (
          <CountScanner countId={count.id} />
        )}
      </section>

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("Counted so far")}</h2>
        <div className="overflow-x-auto rounded-md border bg-card">
          <table className="w-full text-sm">
            <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">{t("Product")}</th>
                <th className="px-3 py-2 font-medium">{t("On record")}</th>
                <th className="px-3 py-2 font-medium">{t("Counted")}</th>
                <th className="px-3 py-2 font-medium">{t("Difference")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line) => (
                <tr key={line.product.id} className="border-b last:border-0">
                  <td className="px-3 py-2.5">
                    <Link
                      to="/products/$productId"
                      params={{ productId: line.product.id }}
                      className="font-medium underline-offset-4 hover:underline"
                    >
                      {line.product.name}
                    </Link>
                    <span className="ml-2 font-mono text-xs text-muted-foreground">
                      {line.product.sku}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {formatBreakdown(line.product.stock_base, line.product.product_units, t)}
                  </td>
                  <td className="px-3 py-2.5 font-mono">
                    {line.scanned ? (
                      <>
                        {formatBreakdown(line.counted, line.product.product_units, t)}
                        {line.cartons.length > 0 && (
                          <span className="block text-xs text-muted-foreground">
                            {line.cartons.map((c) => `${c.label}: ${formatQty(c.counted)}`).join(" · ")}
                          </span>
                        )}
                      </>
                    ) : (
                      <span className="font-sans text-muted-foreground">{count.scanned_only ? t("Not scanned — unchanged") : t("Not scanned yet")}</span>
                    )}
                  </td>
                  <td
                    className={`px-3 py-2.5 font-mono ${
                      line.difference > 0
                        ? "text-stock-in"
                        : line.difference < 0
                          ? "text-stock-out"
                          : ""
                    }`}
                  >
                    {line.difference > 0 ? "+" : ""}
                    {formatQty(line.difference)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="rounded-md border border-dashed p-5">
        <h2 className="text-lg font-semibold">{t("Finish the count")}</h2>
        <div className="mt-3 flex items-center gap-2">
          <Checkbox id="finish-scanned-only" checked={count.scanned_only} disabled={setMode.isPending || finish.isPending} onCheckedChange={(checked) => setMode.mutate(checked === true)} />
          <Label htmlFor="finish-scanned-only">{t("Scanned items only")}</Label>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          {count.scanned_only
            ? t("Only scanned items and component cartons are updated. Unscanned stock stays unchanged.")
            : t("Stock is set to what was counted, and a correction is recorded for every difference. Unscanned component cartons will be set to zero.")}
          {!count.scanned_only && notScanned > 0 &&
            ` ${t("Products not scanned that will be set to zero: {n}.", { n: notScanned })}`}
        </p>
        <Button
          className="mt-4"
          disabled={finish.isPending || totals.isPending || totals.isError || setMode.isPending}
          onClick={() => {
            const warning =
              count.scanned_only
                ? t("Only scanned items and component cartons will be updated; unscanned stock stays unchanged.")
                : notScanned > 0
                ? t("Products not scanned that will be set to zero: {n}.", { n: notScanned })
                : t("Unscanned component cartons will be set to zero.");
            if (window.confirm(`${warning} ${t('Finish "{name}" and update stock? This can\'t be undone.', { name: count.name })}`)) {
              finish.mutate();
            }
          }}
        >
          {finish.isPending ? t("Finishing…") : t("Finish and update stock")}
        </Button>
      </section>
    </div>
  );
}

function CountScanner({ countId }: { countId: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const input = useRef<HTMLInputElement>(null);
  const [typed, setTyped] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [camera, setCamera] = useState(false);
  const [last, setLast] = useState<{ ok: boolean; text: string } | null>(null);
  const scans = useQuery(recentScansQuery(countId));

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["counts", countId] });

  const scan = useMutation({
    mutationFn: async (barcode: string) => {
      const qty = Number(quantity);
      const { data, error } = await supabase.rpc("record_count_scan", {
        _count_id: countId,
        _barcode: barcode,
        _quantity: Number.isFinite(qty) && qty > 0 ? qty : 1,
      });
      if (error) throw error;
      const result = data as { found: boolean; product_name?: string; label?: string; quantity?: number };
      return { barcode, result };
    },
    onSuccess: async ({ barcode, result }) => {
      setLast(
        result.found
          ? {
              ok: true,
              text: t("Counted {qty} × {label} — {name}", { qty: formatQty(result.quantity ?? 1), label: result.label ?? "", name: result.product_name ?? "" }),
            }
          : { ok: false, text: t("No product has barcode {barcode}. Nothing was counted.", { barcode }) },
      );
      setQuantity("1");
      await refresh();
    },
    onError: (e) => setLast({ ok: false, text: friendlyError(e) }),
    onSettled: () => input.current?.focus(),
  });

  const undo = useMutation({
    mutationFn: async (batchId: string) => {
      const { error } = await supabase.from("stock_count_scans").delete().eq("batch_id", batchId);
      if (error) throw error;
    },
    onSuccess: async () => {
      toast.success(t("Scan removed"));
      await refresh();
    },
    onError: (e) => toast.error(friendlyError(e)),
  });

  function submit(value: string) {
    const clean = value.trim();
    if (!clean || scan.isPending) return;
    setTyped("");
    scan.mutate(clean);
  }

  return (
    <div className="mt-5 space-y-4">
      <form
        className="grid grid-cols-[minmax(0,1fr)_5.5rem_auto] items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit(typed);
        }}
      >
        <div className="space-y-1.5">
          <Label htmlFor="count-barcode">{t("Barcode")}</Label>
          <Input
            id="count-barcode"
            ref={input}
            autoFocus
            autoComplete="off"
            inputMode="numeric"
            className="h-11 font-mono text-base"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
          />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="count-qty">{t("How many")}</Label>
          <Input
            id="count-qty"
            type="number"
            min="0"
            step="any"
            className="h-11 font-mono text-base"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
        </div>
        <Button type="submit" size="lg" disabled={scan.isPending}>
          {t("Count")}
        </Button>
      </form>

      <Button variant="outline" size="sm" onClick={() => setCamera((c) => !c)}>
        {camera ? (
          <CameraOff className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Camera className="h-4 w-4" aria-hidden="true" />
        )}
        {camera ? t("Close camera") : t("Scan with camera")}
      </Button>
      {camera && <CameraCounter onCode={submit} />}

      {last && (
        <p
          role="status"
          className={`rounded-md px-3 py-2 text-sm font-medium ${
            last.ok ? "bg-accent" : "border border-destructive/40 bg-destructive/5 text-destructive"
          }`}
        >
          {last.text}
        </p>
      )}

      {scans.data && scans.data.length > 0 && (
        <div>
          <h3 className="mb-2 text-sm font-semibold">{t("Latest scans")}</h3>
          <ul className="divide-y rounded-md border">
            {scans.data.map((s) => (
              <li key={s.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-3 py-2">
                <span className="min-w-0 truncate text-sm">
                  <span className="font-mono">{formatQty(s.quantity)} ×</span> {s.label} —{" "}
                  {s.products.name}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={undo.isPending}
                  onClick={() => undo.mutate(s.batch_id)}
                >
                  <Undo2 className="h-4 w-4" aria-hidden="true" />
                  {t("Undo")}
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The camera keeps seeing the same barcode, so ignore repeats for two seconds. */
function CameraCounter({ onCode }: { onCode: (code: string) => void }) {
  const lastSeen = useRef({ code: "", at: 0 });
  return (
    <BarcodeScanner
      onDetected={(code) => {
        const now = Date.now();
        if (code === lastSeen.current.code && now - lastSeen.current.at < 2000) {
          lastSeen.current.at = now;
          return;
        }
        lastSeen.current = { code, at: now };
        onCode(code);
      }}
    />
  );
}
