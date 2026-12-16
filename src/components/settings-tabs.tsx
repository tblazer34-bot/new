import { Link } from "@tanstack/react-router";
import { useT } from "@/lib/i18n";

const tabs = [
  { to: "/settings", label: "Language", adminOnly: false },
  { to: "/categories", label: "Categories", adminOnly: true },
  { to: "/team", label: "Team", adminOnly: true },
] as const;

/** The pages grouped under Settings; Categories and Team are for admins only. */
export function SettingsTabs({ isAdmin }: { isAdmin: boolean }) {
  const t = useT();
  return (
    <nav aria-label={t("Settings")} className="flex gap-1 overflow-x-auto border-b pb-2">
      {tabs
        .filter((tab) => isAdmin || !tab.adminOnly)
        .map((tab) => (
          <Link
            key={tab.to}
            to={tab.to}
            className="whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium text-muted-foreground hover:bg-accent hover:text-foreground"
            activeProps={{ className: "bg-accent text-foreground" }}
          >
            {t(tab.label)}
          </Link>
        ))}
    </nav>
  );
}
