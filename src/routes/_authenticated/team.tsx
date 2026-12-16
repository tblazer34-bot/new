import { useT } from "@/lib/i18n";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SettingsTabs } from "@/components/settings-tabs";
import { ROLES, roleOf, setUserRole, teamQuery, type TeamRole } from "@/lib/team";

export const Route = createFileRoute("/_authenticated/team")({
  head: () => ({
    meta: [
      { title: "Team — Stockroom" },
      { name: "description", content: "Approve who can use the stockroom." },
      { property: "og:title", content: "Team — Stockroom" },
      { property: "og:description", content: "Approve who can use the stockroom." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) => {
    // The database enforces this too; the redirect only keeps non-admins off an empty page.
    if (!context.access.isAdmin) throw redirect({ to: "/dashboard" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(teamQuery),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: TeamPage,
});

function TeamPage() {
  const t = useT();
  const { data: people } = useSuspenseQuery(teamQuery);
  const queryClient = useQueryClient();
  const change = useMutation({
    mutationFn: (v: { userId: string; role: TeamRole }) => setUserRole(v.userId, v.role),
    onSuccess: (_d, v) => {
      toast.success(v.role === "none" ? t("Access removed") : t("Role saved"));
      return queryClient.invalidateQueries({ queryKey: teamQuery.queryKey });
    },
    onError: (err) => toast.error(err instanceof Error ? t(err.message) : t("That didn't work.")),
  });
  const waiting = people.filter((p) => !p.is_staff).length;
  const { user } = Route.useRouteContext();

  return (
    <div className="space-y-6">
      <SettingsTabs isAdmin />
      <div>
        <h1 className="text-2xl font-bold">{t("Team")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("New accounts cannot see or change any stock until you give them a role. Staff work with the stock; admins can also change roles here.")}
          {waiting > 0 ? ` ${t("Waiting for approval: {n}.", { n: waiting })}` : ""}
        </p>
      </div>
      <ul className="divide-y rounded-md border bg-card">
        {people.map((p) => (
          <li
            key={p.user_id}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3"
          >
            <div className="min-w-0">
              <p className="truncate font-medium">{p.email}</p>
              <p className="text-sm text-muted-foreground">
                {t(p.is_admin ? "Admin" : p.is_staff ? "Staff" : "Waiting for approval")} · {t("joined")}{" "}
                {new Date(p.joined_at).toLocaleDateString()}
              </p>
            </div>
            {p.user_id === user.id ? (
              <span className="text-sm text-muted-foreground">{t("You")}</span>
            ) : (
              <select
                aria-label={t("Role for {email}", { email: p.email })}
                className="h-9 shrink-0 rounded-md border border-input bg-background px-2 text-sm"
                value={roleOf(p)}
                disabled={change.isPending}
                onChange={(e) => {
                  const role = ROLES.find((r) => r.value === e.target.value);
                  if (role) change.mutate({ userId: p.user_id, role: role.value });
                }}
              >
                {ROLES.map((r) => (
                  <option key={r.value} value={r.value}>
                    {t(r.label)}
                  </option>
                ))}
              </select>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
