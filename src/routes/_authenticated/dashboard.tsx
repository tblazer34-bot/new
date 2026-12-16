import { useT } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { ScanBarcode, TriangleAlert } from "lucide-react";
import { MovementsTable } from "@/components/movements-table";
import { SheetCard } from "@/components/sheet-card";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { acknowledgeShortages, cartonAlertAcksQuery } from "@/lib/carton-alerts";
import { shortageText, unacknowledgedShortages } from "@/lib/carton-shortage";
import { friendlyError, isLowStock, movementsQuery, productsQuery } from "@/lib/inventory";
import { formatBreakdown } from "@/lib/units";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{"title": "Dashboard \u2014 Stockroom"}, {"name": "description", "content": "Review Stockroom inventory totals, low stock and recent movements."}, {"property": "og:title", "content": "Dashboard \u2014 Stockroom"}, {"property": "og:description", "content": "Review Stockroom inventory totals, low stock and recent movements."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context }) =>
    Promise.all([
      context.queryClient.ensureQueryData(productsQuery),
      context.queryClient.ensureQueryData(movementsQuery()),
      context.queryClient.ensureQueryData(cartonAlertAcksQuery),
    ]),
  component: Dashboard,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Dashboard() {
  const t = useT();
  const { access } = Route.useRouteContext();
  const { data: products } = useSuspenseQuery(productsQuery);
  const { data: movements } = useSuspenseQuery(movementsQuery());
  const low = products.filter(isLowStock);
  const { data: acks } = useSuspenseQuery(cartonAlertAcksQuery);
  const queryClient = useQueryClient();
  const incomplete = products.filter((p) => shortageText(p.product_parts));
  const toAlert = unacknowledgedShortages(incomplete, acks);
  const acknowledge = useMutation({
    mutationFn: () => acknowledgeShortages(toAlert),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cartonAlertAcksQuery.queryKey }),
    onError: (e) => toast.error(friendlyError(e)),
  });
  const today = new Date().toDateString();
  const movementsToday = movements.filter(
    (m) => new Date(m.created_at).toDateString() === today,
  ).length;

  const stats = [
    { label: t("Products"), value: products.length },
    { label: t("Low on stock"), value: low.length },
    { label: t("Incomplete sets"), value: incomplete.length },
    { label: t("Movements today"), value: movementsToday },
  ];

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-3xl font-bold">{t("Dashboard")}</h1>
        <Button asChild size="lg" className="bg-signal text-signal-foreground hover:bg-signal/90">
          <Link to="/scan">
            <ScanBarcode className="h-5 w-5" aria-hidden="true" />
            {t("Scan a barcode")}
          </Link>
        </Button>
      </div>

      {access.isAdmin && toAlert.length > 0 && (
        <div
          role="alert"
          className="grid grid-cols-[auto_minmax(0,1fr)] gap-3 rounded-md border border-signal bg-signal/10 p-4"
        >
          <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-signal" aria-hidden="true" />
          <div className="min-w-0">
            <p className="font-semibold">
              {t("Products with a missing or short carton: {n}", { n: toAlert.length })}
            </p>
            <p className="mt-1 text-sm text-muted-foreground">
              {toAlert.map((p) => p.name).join(", ")}.{" "}
              <a href="#incomplete-sets" className="font-medium text-foreground underline underline-offset-4">
                {t("See which cartons")}
              </a>
            </p>
            <Button
              size="sm"
              variant="outline"
              className="mt-3"
              disabled={acknowledge.isPending}
              onClick={() => acknowledge.mutate()}
            >
              {acknowledge.isPending ? t("Saving…") : t("Acknowledge")}
            </Button>
          </div>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="rounded-md border bg-card p-5">
            <p className="text-xs uppercase tracking-wide text-muted-foreground">{s.label}</p>
            <p className="mt-2 font-mono text-4xl font-semibold">{s.value}</p>
          </div>
        ))}
      </div>

      {products.length === 0 && (
        <div className="rounded-md border border-dashed p-8 text-center">
          <h2 className="text-lg font-semibold">{t("Start by adding your first product")}</h2>
          <p className="mt-1 text-sm text-muted-foreground">
            {t("Give it a barcode and its packaging units, then record stock coming in.")}
          </p>
          <Button asChild className="mt-4">
            <Link to="/products">{t("Go to products")}</Link>
          </Button>
        </div>
      )}

      {low.length > 0 && (
        <section>
          <h2 className="mb-3 text-lg font-semibold">{t("Low on stock")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {low.map((p) => (
              <li key={p.id}>
                <Link
                  to="/products/$productId"
                  params={{ productId: p.id }}
                  className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-4 py-3 hover:bg-accent"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="font-mono text-sm text-stock-out">
                    {formatBreakdown(p.stock_base, p.product_units, t)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {incomplete.length > 0 && (
        <section id="incomplete-sets" className="scroll-mt-24">
          <h2 className="mb-3 text-lg font-semibold">{t("Incomplete sets")}</h2>
          <ul className="divide-y rounded-md border bg-card">
            {incomplete.map((p) => (
              <li key={p.id}>
                <Link
                  to="/products/$productId"
                  params={{ productId: p.id }}
                  className="grid gap-1 px-4 py-3 hover:bg-accent sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3"
                >
                  <span className="truncate font-medium">{p.name}</span>
                  <span className="text-sm text-muted-foreground">{shortageText(p.product_parts, t)}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <SheetCard />

      <section>
        <h2 className="mb-3 text-lg font-semibold">{t("Latest movements")}</h2>
        <MovementsTable movements={movements.slice(0, 8)} />
      </section>
    </div>
  );
}
