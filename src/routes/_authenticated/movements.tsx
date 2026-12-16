import { useT } from "@/lib/i18n";
import { createFileRoute } from "@tanstack/react-router";
import { useSuspenseQuery } from "@tanstack/react-query";
import { MovementsTable } from "@/components/movements-table";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { movementsQuery } from "@/lib/inventory";
import { Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { validateMovementFilters } from "@/lib/movement-search";

export const Route = createFileRoute("/_authenticated/movements")({
  validateSearch: validateMovementFilters,
  loaderDeps: ({ search }) => search,
  head: () => ({ meta: [{"title": "Stock movements \u2014 Stockroom"}, {"name": "description", "content": "Review Stockroom stock-in and stock-out history for products and component cartons."}, {"property": "og:title", "content": "Stock movements \u2014 Stockroom"}, {"property": "og:description", "content": "Review Stockroom stock-in and stock-out history for products and component cartons."}, {"property": "og:type", "content": "website"}, {"name": "twitter:card", "content": "summary"}] }),
  loader: ({ context, deps }) => context.queryClient.ensureQueryData(movementsQuery(undefined, deps)),
  component: Movements,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Movements() {
  const t = useT();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { data } = useSuspenseQuery(movementsQuery(undefined, search));
  const filtered = Boolean(search.sku || search.barcode || search.date);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">{t("Stock movements")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered ? t(data.length === 200 ? "{n} matching movements (latest 200)." : "{n} matching movements.", { n: data.length }) : t("The latest 200 stock ins and outs.")}
        </p>
      </div>
      <form
        key={JSON.stringify(search)}
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          const values = new FormData(event.currentTarget);
          void navigate({ search: validateMovementFilters(Object.fromEntries(values)) });
        }}
      >
        <div className="min-w-0 flex-1 basis-40 space-y-1.5">
          <Label htmlFor="movement-date">{t("Date")}</Label>
          <Input id="movement-date" name="date" type="date" className="bg-card" defaultValue={search.date ?? ""} />
        </div>
        <div className="min-w-0 flex-1 basis-40 space-y-1.5">
          <Label htmlFor="movement-sku">{t("SKU")}</Label>
          <Input id="movement-sku" name="sku" type="search" placeholder={t("Search SKU")} className="bg-card" defaultValue={search.sku ?? ""} />
        </div>
        <div className="min-w-0 flex-1 basis-40 space-y-1.5">
          <Label htmlFor="movement-barcode">{t("Barcode")}</Label>
          <Input id="movement-barcode" name="barcode" type="search" placeholder={t("Product or carton barcode")} className="bg-card" defaultValue={search.barcode ?? ""} />
        </div>
        <Button type="submit"><Search aria-hidden="true" />{t("Search")}</Button>
        {filtered && <Button type="button" variant="outline" onClick={() => void navigate({ search: {} })}><X aria-hidden="true" />{t("Clear")}</Button>}
      </form>
      {filtered && data.length === 0 ? (
        <p className="border border-dashed rounded-md p-6 text-center text-sm text-muted-foreground">{t("No movements match your search.")}</p>
      ) : <MovementsTable movements={data} />}
    </div>
  );
}
