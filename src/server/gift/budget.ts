import type { CatalogOffer } from "../market/catalog";

export type Currency = "KZT" | "USD" | "EUR" | "RUB";
export type Money = { minor: number; currency: Currency };
const iso: Record<string, Currency> = { KZT:"KZT", "₸":"KZT", "ТГ":"KZT", "ТЕҢГЕ":"KZT", "ТЕНГЕ":"KZT", USD:"USD", "$":"USD", EUR:"EUR", "€":"EUR", RUB:"RUB", "₽":"RUB", "РУБ":"RUB" };
export const maxMinor = 100_000_000_000;

// The existing budget is a free-form room label, not a money column.
// Accept explicit two-decimal currencies only. Never infer a range or an exchange rate.
export function roomBudget(label: string): Money | null {
  const normalized = label.normalize("NFKC").trim().toUpperCase();
  const parts = /^(?:ДО |UP TO |ДЕЙІН )?([A-ZА-ЯҢ₸₽€$]+)?\s*([0-9]{1,10}|[0-9]{1,3}(?: [0-9]{3}){1,3})(?:[.,]([0-9]{1,2}))?\s*([A-ZА-ЯҢ₸₽€$]+)?\.?$/u.exec(normalized);
  if (!parts || !!parts[1] === !!parts[4]) return null;
  const currency = iso[parts[1] || parts[4]];
  const minor = Number(parts[2].replaceAll(" ", "")) * 100 + Number((parts[3] ?? "").padEnd(2, "0"));
  return currency && minor > 0 && minor <= maxMinor ? { minor, currency } : null;
}

export function resolveBudget(group: Money | null, personal?: Money): Money | null {
  if (!personal) return group;
  if (!Number.isSafeInteger(personal.minor) || personal.minor < 1 || personal.minor > maxMinor) return null;
  return group && (group.currency !== personal.currency || personal.minor > group.minor) ? null : personal;
}

export interface Bundle {
  items: CatalogOffer[];
  totalMinor: number;
  remainingMinor: number;
  unknownDelivery: boolean;
}
export type Replacement = { keep: string[]; remove: string };

const normalize = (s: string) => s.normalize("NFKC").toLowerCase().replace(/[\s\-_.]+/g, " ").trim();
function sameProduct(a: CatalogOffer, b: CatalogOffer) {
  return a.key === b.key || a.url.split(/[?#]/)[0] === b.url.split(/[?#]/)[0] ||
    (!!a.comparisonKey && a.comparisonKey === b.comparisonKey) || normalize(a.title) === normalize(b.title);
}

export function buildBundles(inventory: readonly CatalogOffer[], limit: Money, swap?: Replacement): Bundle[] {
  if (!Number.isSafeInteger(limit.minor) || limit.minor < 1 || limit.minor > maxMinor) return [];
  const keep = new Set(swap?.keep);
  if (swap && (keep.size !== swap.keep.length || keep.size > 2 || keep.has(swap.remove))) return [];
  const removed = swap && inventory.find(i => i.key === swap.remove);
  // If a previous item disappeared, do not silently change the whole set.
  if (swap && !removed) return [];
  const entries = inventory.filter(i =>
    i.currency === limit.currency && Number.isSafeInteger(i.priceMinor) && i.priceMinor > 0 && i.priceMinor <= limit.minor &&
    (i.deliveryMinor === null || (Number.isSafeInteger(i.deliveryMinor) && i.deliveryMinor >= 0 && i.deliveryMinor <= limit.minor - i.priceMinor)) &&
    (!removed || !sameProduct(i, removed))
  ).sort((a,b) => Number(keep.has(b.key)) - Number(keep.has(a.key)) ||
    Number(a.deliveryMinor === null) - Number(b.deliveryMinor === null) || b.relevance - a.relevance ||
    a.priceMinor - b.priceMinor || a.key.localeCompare(b.key)).slice(0, 36);
  const best = new Map<number, { bundle: Bundle; score: number }>();
  function append(previous: CatalogOffer[], index: number, subtotal: number, points: number) {
    for (let n = index; n < entries.length; n++) {
      const item = entries[n];
      const totalMinor = subtotal + item.priceMinor + (item.deliveryMinor ?? 0);
      if (totalMinor > limit.minor || previous.some(p => sameProduct(p, item))) continue;
      const items = [...previous, item];
      const score = points + item.relevance;
      const unknownDelivery = items.some(i => i.deliveryMinor === null);
      const size = items.length;
      if (!swap || (size === keep.size + 1 && swap.keep.every(id => items.some(i => i.key === id)))) {
        const old = best.get(size);
        const better = !old || (!unknownDelivery && old.bundle.unknownDelivery) ||
          (unknownDelivery === old.bundle.unknownDelivery && (score > old.score ||
            (score === old.score && totalMinor < old.bundle.totalMinor)));
        if (better) best.set(size, { score, bundle: { items, totalMinor, remainingMinor: limit.minor - totalMinor, unknownDelivery } });
      }
      if (size < (swap ? keep.size + 1 : 3)) append(items, n+1, totalMinor, score);
    }
  }
  append([], 0, 0, 0);
  return Array.from(best.values(), row => row.bundle);
}
