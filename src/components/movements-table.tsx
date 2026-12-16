import { formatDate, useT } from "@/lib/i18n";
import { Link } from "@tanstack/react-router";
import type { Movement } from "@/lib/inventory";
import { formatQty } from "@/lib/units";

export function MovementsTable({
  movements,
  showProduct = true,
}: {
  movements: Movement[];
  showProduct?: boolean;
}) {
  const t = useT();
  if (movements.length === 0) {
    return (
      <p className="rounded-md border border-dashed p-6 text-center text-sm text-muted-foreground">
        {t("No stock movements yet.")}
      </p>
    );
  }
  return (
    <div className="overflow-x-auto rounded-md border bg-card">
      <table className="w-full text-sm">
        <thead className="border-b bg-muted text-start text-xs uppercase tracking-wide text-muted-foreground">
          <tr>
            <th className="px-3 py-2 font-medium">{t("When")}</th>
            {showProduct && <th className="px-3 py-2 font-medium">{t("Product")}</th>}
            <th className="px-3 py-2 font-medium">{t("Change")}</th>
            <th className="px-3 py-2 font-medium">{t("Reason")}</th>
            <th className="px-3 py-2 font-medium">{t("Note")}</th>
          </tr>
        </thead>
        <tbody>
          {movements.map((m) => (
            <tr key={m.id} className="border-b last:border-0">
              <td className="whitespace-nowrap px-3 py-2 font-mono text-xs text-muted-foreground">
                {formatDate(new Date(m.created_at), "d MMM yyyy HH:mm")}
              </td>
              {showProduct && (
                <td className="px-3 py-2">
                  <Link
                    to="/products/$productId"
                    params={{ productId: m.product_id }}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {m.products.name}
                  </Link>
                </td>
              )}
              <td
                className={`whitespace-nowrap px-3 py-2 font-mono font-medium ${
                  m.direction === "in" ? "text-stock-in" : "text-stock-out"
                }`}
              >
                {m.direction === "in" ? "+" : "−"}
                {formatQty(m.quantity)} {t(m.product_units.name)}
                {m.product_parts && (
                  <span className="text-muted-foreground"> · {t("carton {label}", { label: m.product_parts.label })}</span>
                )}
              </td>
              <td className="px-3 py-2">{t(m.reason)}</td>
              <td className="px-3 py-2 text-muted-foreground">{m.note}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
