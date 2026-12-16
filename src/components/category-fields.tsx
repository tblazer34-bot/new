import { useT } from "@/lib/i18n";
import { selectClass } from "@/components/movement-form";
import { Label } from "@/components/ui/label";
import type { CategoryNode } from "@/lib/category-list";

export interface CategoryChoice {
  category: string;
  subcategory: string;
}

/** Two required pickers; the choices come only from the list admins keep. */
export function CategoryFields({
  idPrefix,
  list,
  value,
  onChange,
}: {
  idPrefix: string;
  list: CategoryNode[];
  value: CategoryChoice;
  onChange: (next: CategoryChoice) => void;
}) {
  const t = useT();
  const current = list.find((c) => c.name === value.category);
  const subs = current?.subcategories ?? [];
  const sub = subs.some((s) => s.name === value.subcategory) ? value.subcategory : "";
  return (
    <>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${idPrefix}-category`}>{t("Category")}</Label>
        <select
          id={`${idPrefix}-category`}
          required
          className={selectClass}
          value={current?.name ?? ""}
          onChange={(e) => onChange({ category: e.target.value, subcategory: "" })}
        >
          <option value="">{t("Choose…")}</option>
          {list.map((c) => (
            <option key={c.id} value={c.name}>
              {c.name}
            </option>
          ))}
        </select>
      </div>
      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${idPrefix}-subcategory`}>{t("Subcategory")}</Label>
        <select
          id={`${idPrefix}-subcategory`}
          required
          disabled={!current}
          className={selectClass}
          value={sub}
          onChange={(e) => onChange({ category: value.category, subcategory: e.target.value })}
        >
          <option value="">{t("Choose…")}</option>
          {subs.map((s) => (
            <option key={s.id} value={s.name}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      {list.length === 0 && (
        <p className="col-span-full text-xs text-muted-foreground">
          {t("The category list is empty. An admin needs to fill it in on the Categories page first.")}
        </p>
      )}
      {current && subs.length === 0 && (
        <p className="col-span-full text-xs text-muted-foreground">
          {t("{name} has no subcategories yet. An admin needs to add one on the Categories page.", { name: current.name })}
        </p>
      )}
    </>
  );
}
