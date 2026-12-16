// The category list rules, free of any browser or database code so they can be tested.

export interface CategoryNode {
  id: string;
  name: string;
  subcategories: { id: string; name: string }[];
}

interface CategoryRow {
  id: string;
  name: string;
  parent_id: string | null;
}

const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);

export function buildCategoryList(rows: CategoryRow[]): CategoryNode[] {
  return rows
    .filter((r) => r.parent_id === null)
    .map((c) => ({
      id: c.id,
      name: c.name,
      subcategories: rows
        .filter((r) => r.parent_id === c.id)
        .map((s) => ({ id: s.id, name: s.name }))
        .sort(byName),
    }))
    .sort(byName);
}

/**
 * An item needs a category and a subcategory that are both on the list, the
 * subcategory under that category. Returns the names as the list spells them,
 * or null when the pair is not allowed.
 */
export function findListed(
  list: CategoryNode[],
  category: string,
  subcategory: string,
): { category: string; subcategory: string } | null {
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();
  const cat = list.find((c) => same(c.name, category));
  const sub = cat?.subcategories.find((s) => same(s.name, subcategory));
  return cat && sub ? { category: cat.name, subcategory: sub.name } : null;
}
