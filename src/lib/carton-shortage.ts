import { english, type Translate } from "./i18n";
type ShortageParts = { label: string; position: number; stock: number }[];

export interface CartonShortage {
  label: string;
  /** How many more of this carton are needed to match the fullest carton. */
  short: number;
  /** True when none of this carton is in stock. */
  missing: boolean;
}

/** Component cartons with fewer in stock than the fullest carton of the same product. */
export function cartonShortages(parts: ShortageParts): CartonShortage[] {
  const most = Math.max(0, ...parts.map((part) => part.stock));
  return [...parts]
    .sort((a, b) => a.position - b.position)
    .filter((part) => part.stock < most)
    .map((part) => ({ label: part.label, short: most - part.stock, missing: part.stock === 0 }));
}

export function shortageLabel(
  shortage: Pick<CartonShortage, "short" | "missing">,
  tr: Translate = english,
): string {
  return shortage.missing
    ? tr("Missing ({n} needed)", { n: shortage.short })
    : tr("Short by {n}", { n: shortage.short });
}

/** One line for lists and the sheet: "2/4: Missing (3 needed), 3/4: Short by 1"; empty when the set is even. */
export function shortageText(parts: ShortageParts, tr: Translate = english): string {
  return cartonShortages(parts).map((s) => `${s.label}: ${shortageLabel(s, tr)}`).join(", ");
}

/**
 * Products whose current shortage this person has not acknowledged yet.
 * A shortage that changed since the acknowledgement counts as new.
 */
export function unacknowledgedShortages<P extends { id: string; product_parts: ShortageParts }>(
  products: P[],
  acks: { product_id: string; shortage: string }[],
): P[] {
  const seen = new Map(acks.map((ack) => [ack.product_id, ack.shortage]));
  return products.filter((product) => {
    const text = shortageText(product.product_parts);
    return text !== "" && seen.get(product.id) !== text;
  });
}
