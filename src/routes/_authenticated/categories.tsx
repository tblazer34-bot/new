import { useT } from "@/lib/i18n";
import { useState } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useMutation, useQueryClient, useSuspenseQuery } from "@tanstack/react-query";
import { Pencil, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SettingsTabs } from "@/components/settings-tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useSheetSync } from "@/hooks/use-sheet-sync";
import {
  addCategory,
  categoriesQuery,
  categoryError,
  deleteCategory,
  renameCategory,
} from "@/lib/categories";

export const Route = createFileRoute("/_authenticated/categories")({
  head: () => ({
    meta: [
      { title: "Categories — Stockroom" },
      { name: "description", content: "The categories and subcategories items can be filed under." },
      { property: "og:title", content: "Categories — Stockroom" },
      { property: "og:description", content: "The categories and subcategories items can be filed under." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  beforeLoad: ({ context }) => {
    // The database enforces this too; the redirect only keeps non-admins off a page they can't use.
    if (!context.access.isAdmin) throw redirect({ to: "/dashboard" });
  },
  loader: ({ context }) => context.queryClient.ensureQueryData(categoriesQuery),
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
  component: CategoriesPage,
});

type Change =
  | { kind: "add"; name: string; parentId: string | null }
  | { kind: "rename"; id: string; name: string }
  | { kind: "delete"; id: string };

function CategoriesPage() {
  const t = useT();
  const { data: list } = useSuspenseQuery(categoriesQuery);
  const queryClient = useQueryClient();
  const syncSheet = useSheetSync();
  const change = useMutation({
    mutationFn: (c: Change) =>
      c.kind === "add"
        ? addCategory(c.name, c.parentId)
        : c.kind === "rename"
          ? renameCategory(c.id, c.name)
          : deleteCategory(c.id),
    onSuccess: async (_d, c) => {
      toast.success(c.kind === "add" ? t("Added") : c.kind === "rename" ? t("Renamed") : t("Deleted"));
      if (c.kind === "rename") syncSheet();
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: categoriesQuery.queryKey }),
        queryClient.invalidateQueries({ queryKey: ["products"] }),
      ]);
    },
    onError: (e) => toast.error(categoryError(e)),
  });

  const rename = (id: string, current: string) => {
    const name = window.prompt(t("New name"), current)?.trim();
    if (name && name !== current) change.mutate({ kind: "rename", id, name });
  };
  const remove = (id: string, name: string) => {
    if (window.confirm(t("Delete {name}?", { name }))) change.mutate({ kind: "delete", id });
  };

  return (
    <div className="space-y-6">
      <SettingsTabs isAdmin />
      <div>
        <h1 className="text-2xl font-bold">{t("Categories")}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Every item must have a category and a subcategory from this list. Only admins can change it. Renaming an entry also renames it on the items that use it.")}
        </p>
      </div>

      <AddForm
        label={t("New category")}
        placeholder={t("Bedroom")}
        button={t("Add category")}
        disabled={change.isPending}
        onAdd={(name) => change.mutate({ kind: "add", name, parentId: null })}
      />

      {list.length === 0 ? (
        <p className="rounded-md border border-dashed p-8 text-center text-sm text-muted-foreground">
          {t("No categories yet. Add the first one above, then give it subcategories.")}
        </p>
      ) : (
        <ul className="space-y-4">
          {list.map((c) => (
            <li key={c.id} className="rounded-md border bg-card" data-testid="category">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 border-b px-4 py-3">
                <h2 className="min-w-0 truncate text-lg font-semibold">{c.name}</h2>
                <RowButtons
                  name={c.name}
                  disabled={change.isPending}
                  onRename={() => rename(c.id, c.name)}
                  onDelete={() => remove(c.id, c.name)}
                />
              </div>
              <ul className="divide-y">
                {c.subcategories.map((s) => (
                  <li
                    key={s.id}
                    className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 px-4 py-2"
                  >
                    <span className="min-w-0 truncate text-sm">{s.name}</span>
                    <RowButtons
                      name={`${c.name} › ${s.name}`}
                      disabled={change.isPending}
                      onRename={() => rename(s.id, s.name)}
                      onDelete={() => remove(s.id, s.name)}
                    />
                  </li>
                ))}
                {c.subcategories.length === 0 && (
                  <li className="px-4 py-2 text-sm text-muted-foreground">
                    {t("No subcategories yet — items can't use this category until it has one.")}
                  </li>
                )}
              </ul>
              <div className="border-t px-4 py-3">
                <AddForm
                  label={t("New subcategory in {name}", { name: c.name })}
                  placeholder={t("Beds")}
                  button={t("Add subcategory")}
                  disabled={change.isPending}
                  onAdd={(name) => change.mutate({ kind: "add", name, parentId: c.id })}
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function RowButtons({
  name,
  disabled,
  onRename,
  onDelete,
}: {
  name: string;
  disabled: boolean;
  onRename: () => void;
  onDelete: () => void;
}) {
  const t = useT();
  return (
    <div className="flex shrink-0 gap-1">
      <Button variant="ghost" size="sm" disabled={disabled} aria-label={t("Rename {name}", { name })} onClick={onRename}>
        <Pencil className="h-4 w-4" aria-hidden="true" />
      </Button>
      <Button variant="ghost" size="sm" disabled={disabled} aria-label={t("Delete {name}", { name })} onClick={onDelete}>
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </Button>
    </div>
  );
}

function AddForm({
  label,
  placeholder,
  button,
  disabled,
  onAdd,
}: {
  label: string;
  placeholder: string;
  button: string;
  disabled: boolean;
  onAdd: (name: string) => void;
}) {
  const [name, setName] = useState("");
  return (
    <form
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:max-w-md"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        onAdd(name.trim());
        setName("");
      }}
    >
      <Input
        aria-label={label}
        placeholder={placeholder}
        required
        maxLength={60}
        className="bg-background"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <Button type="submit" variant="secondary" disabled={disabled}>
        {button}
      </Button>
    </form>
  );
}
