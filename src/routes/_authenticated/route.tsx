import { useT } from "@/lib/i18n";
import { createFileRoute, Link, Outlet, redirect, useNavigate, useRouter, useRouterState } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { LogOut } from "lucide-react";
import { Logo } from "@/components/logo";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";
import { fetchMyAccess } from "@/lib/team";

// The session lives in browser storage, so this gate and everything under it is client-only.
export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    // Shown controls only; the database decides what each person can really reach.
    const access = await fetchMyAccess(data.user.id);
    return { user: { id: data.user.id, email: data.user.email ?? "" }, access };
  },
  component: AppShell,
});

const nav = [
  { to: "/dashboard", label: "Dashboard" },
  { to: "/scan", label: "Scan" },
  { to: "/products", label: "Products" },
  { to: "/movements", label: "Movements" },
  { to: "/count", label: "Stock count" },
  { to: "/transfer", label: "Export / import" },
  { to: "/settings", label: "Settings" },
] as const;

function AppShell() {
  const t = useT();
  const { user, access } = Route.useRouteContext();
  const router = useRouter();
  // Categories and Team live under Settings, so Settings stays marked while they are open.
  const inSettings = useRouterState({
    select: (s) => s.location.pathname === "/categories" || s.location.pathname === "/team",
  });
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b bg-card print:hidden">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-6 gap-y-2 px-4 py-3 md:flex">
          <Link to="/dashboard">
            <Logo />
          </Link>
          <div className="flex items-center gap-2 md:order-last md:ms-auto">
            <span className="hidden max-w-48 truncate text-sm text-muted-foreground 2xl:inline">
              {user.email}
            </span>
            <Button variant="outline" size="sm" onClick={() => void signOut()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              {t("Sign out")}
            </Button>
          </div>
          <nav
            aria-label="Main"
            className={access.isStaff ? "col-span-2 flex gap-1 overflow-x-auto" : "hidden"}
          >
            {nav.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className={`whitespace-nowrap rounded-md px-3 py-1.5 text-sm font-medium ${item.to === "/settings" && inSettings ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:bg-accent hover:text-foreground"}`}
                activeProps={{ className: "bg-primary text-primary-foreground hover:bg-primary hover:text-primary-foreground" }}
              >
                {t(item.label)}
              </Link>
            ))}
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 print:p-0">
        {access.isStaff ? (
          <Outlet />
        ) : (
          <div className="mx-auto max-w-md py-16 text-center">
            <h1 className="text-xl font-semibold">{t("Waiting for approval")}</h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {t("Your account was created, but an admin has to approve it before you can see the stock. Ask them to open the Team page and approve {email}.", { email: user.email })}
            </p>
            <Button className="mt-6" variant="outline" onClick={() => void router.invalidate()}>
              {t("Check again")}
            </Button>
          </div>
        )}
      </main>
    </div>
  );
}
