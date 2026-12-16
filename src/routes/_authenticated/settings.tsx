import { createFileRoute } from "@tanstack/react-router";
import { SettingsTabs } from "@/components/settings-tabs";
import { Button } from "@/components/ui/button";
import { setLang, useLang, useT, type Lang } from "@/lib/i18n";

export const Route = createFileRoute("/_authenticated/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Stockroom" },
      { name: "description", content: "Choose the Stockroom language and manage categories and the team." },
      { property: "og:title", content: "Settings — Stockroom" },
      { property: "og:description", content: "Choose the Stockroom language and manage categories and the team." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: SettingsPage,
});

const LANGUAGES: { value: Lang; name: string }[] = [
  { value: "en", name: "English" },
  { value: "ar", name: "العربية" },
];

function SettingsPage() {
  const { access } = Route.useRouteContext();
  const t = useT();
  const lang = useLang();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl font-bold">{t("Settings")}</h1>
      <SettingsTabs isAdmin={access.isAdmin} />
      <section className="rounded-md border bg-card p-5">
        <h2 className="text-lg font-semibold">{t("Language")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Choose the language of the app. The choice is remembered on this device.")}
        </p>
        <div role="group" aria-label={t("Language")} className="mt-4 flex flex-wrap gap-2">
          {LANGUAGES.map((l) => (
            <Button
              key={l.value}
              lang={l.value}
              variant={lang === l.value ? "default" : "outline"}
              aria-pressed={lang === l.value}
              onClick={() => setLang(l.value)}
            >
              {l.name}
            </Button>
          ))}
        </div>
      </section>
    </div>
  );
}
