import { LanguageSwitch } from "@/components/language-switch";
import { useT } from "@/lib/i18n";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Boxes, ScanBarcode, ArrowLeftRight } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";

const description =
  "Scan product and component-carton barcodes, record stock movements, and track complete products.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Stockroom — inventory with barcode scanning" },
      { name: "description", content: description },
      { property: "og:title", content: "Stockroom — inventory with barcode scanning" },
      { property: "og:description", content: description },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Index,
});

const features = [
  {
    icon: ScanBarcode,
    title: "Scan to find",
    text: "Find a product or its numbered component carton by barcode.",
  },
  {
    icon: Boxes,
    title: "Products and component cartons",
    text: "Track single-carton products or distinct cartons assembled into a complete product.",
  },
  {
    icon: ArrowLeftRight,
    title: "Every movement kept",
    text: "Stock in and stock out are logged with a reason, and stock can never drop below zero.",
  },
];

function Index() {
  const t = useT();
  return (
    <div className="min-h-screen bg-background">
      <header className="mx-auto flex max-w-5xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex items-center gap-2">
        <LanguageSwitch />
        <Button asChild variant="outline">
          <Link to="/auth">{t("Sign in")}</Link>
        </Button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-5 pb-20 pt-12 sm:pt-20">
        <p className="font-mono text-xs uppercase tracking-widest text-muted-foreground">
          {t("Inventory management")}
        </p>
        <h1 className="mt-4 max-w-3xl text-4xl font-bold leading-tight sm:text-6xl">
          {t("Know what's on the shelf, down to the")} <span className="bg-signal px-2">{t("last piece")}</span>.
        </h1>
        <p className="mt-6 max-w-xl text-lg text-muted-foreground">{t(description)}</p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Button asChild size="lg">
            <Link to="/dashboard">{t("Open Stockroom")}</Link>
          </Button>
        </div>
        <div className="mt-16 grid gap-4 sm:grid-cols-3">
          {features.map((f) => (
            <div key={f.title} className="rounded-md border bg-card p-5">
              <f.icon className="h-6 w-6" aria-hidden="true" />
              <h2 className="mt-4 text-lg font-semibold">{t(f.title)}</h2>
              <p className="mt-2 text-sm text-muted-foreground">{t(f.text)}</p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
