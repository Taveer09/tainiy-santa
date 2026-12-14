export type CatalogQuery = {
  terms: readonly string[];
  maxMinor: number;
  currency: string;
  region: string;
};
export type CatalogOffer = {
  key: string;
  title: string;
  marketplace: string;
  url: string;
  currency: string;
  priceMinor: number;
  deliveryMinor: number | null;
  deliveryDays: number | null;
  fetchedAt: string;
  comparisonKey: string | null;
  relevance: number;
};
export type CatalogResult = {
  status: "available" | "partial" | "empty" | "unavailable" | "currency";
  offers: CatalogOffer[];
};
export type CatalogDeps = {
  endpoint?: string;
  token?: string;
  fetch?: typeof fetch;
  now?: number;
};

const stores = {
  kaspi: ["kaspi.kz"],
  wildberries: ["wildberries.kz", "wildberries.ru"],
  ozon: ["ozon.kz", "ozon.ru"],
} as const;
const maxResponseBytes = 256 * 1024;
const maxPriceMinor = 100_000_000_000;

function numericPrice(value: unknown) {
  if (typeof value !== "number" || !Number.isFinite(value)) return null;
  const minor = Math.round(value * 100);
  return Math.abs(value * 100 - minor) <= 1e-5 && Number.isSafeInteger(minor) &&
    minor >= 0 && minor <= maxPriceMinor ? minor : null;
}
function keyField(value: unknown, max: number) {
  if (typeof value !== "string") return null;
  const result = value.replace(/[\x00-\x1f\x7f]/g, " ").trim();
  return result && result.length <= max ? result : null;
}
function productUrl(value: unknown, marketplace: keyof typeof stores) {
  if (typeof value !== "string" || value.length > 2048) return null;
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      !stores[marketplace].some(host => url.hostname === host || url.hostname.endsWith("." + host))) return null;
  url.hash = "";
  return url.href;
}
export function validateCatalogOffer(value: unknown, relevance: number, now: number): CatalogOffer | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  const marketplace = typeof row.marketplace === "string" ? row.marketplace.toLowerCase().trim() : "";
  if (!Object.hasOwn(stores, marketplace) || row.currency !== "KZT" || row.inStock !== true) return null;
  const url = productUrl(row.productUrl, marketplace as keyof typeof stores);
  const priceMinor = numericPrice(row.price);
  const id = keyField(row.id, 128);
  const title = keyField(row.title, 300);
  const fetched = typeof row.fetchedAt === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,9})?(?:Z|[+-]\d\d:\d\d)$/.test(row.fetchedAt) ?
    Date.parse(row.fetchedAt) : NaN;
  if (!url || !priceMinor || !id || !title || !Number.isFinite(fetched) || fetched > now + 60_000 || fetched < now - 86_400_000) return null;
  const deliveryMinor = numericPrice(row.deliveryCost);
  if (row.deliveryCost != null && deliveryMinor === null) return null;
  const days = typeof row.deliveryDays === "number" && Number.isInteger(row.deliveryDays) &&
    row.deliveryDays >= 0 && row.deliveryDays <= 365 ? row.deliveryDays : null;
  return {
    key: marketplace + ":" + id, title, marketplace, url, currency: "KZT", priceMinor,
    deliveryMinor, deliveryDays: days, fetchedAt: new Date(fetched).toISOString(),
    comparisonKey: keyField(row.comparisonKey, 180), relevance,
  };
}

async function readBoundedJson(response: Response) {
  const type = response.headers.get("Content-Type") ?? "";
  const length = Number(response.headers.get("Content-Length") ?? 0);
  if (!response.ok || response.redirected || !/^application\/(?:json|[\w.-]+\+json)(?:\s*;|$)/i.test(type)
      || length > maxResponseBytes || !response.body) {
    await response.body?.cancel().catch(() => {});
    throw new Error("MARKET_RESPONSE");
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let byteLength = 0;
  let text = "";
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      byteLength += value.byteLength;
      if (byteLength > maxResponseBytes) {
        await reader.cancel().catch(() => {});
        throw new Error("MARKET_SIZE");
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } finally { reader.releaseLock(); }
  const parsed = JSON.parse(text) as { products?: unknown; partial?: unknown };
  if (!parsed || typeof parsed !== "object" || !Array.isArray(parsed.products) || parsed.products.length > 300) throw new Error("MARKET_FORMAT");
  return { rows: parsed.products as unknown[], partial: parsed.partial === true };
}

function queryTerms(values: readonly string[]) {
  const terms = new Set<string>();
  for (const value of values.slice(0, 12)) {
    if (typeof value !== "string") continue;
    const trimmed = value.normalize("NFKC").replace(/\s+/g, " ").trim();
    if (trimmed.length < 2 || trimmed.length > 96 || !/^[\p{L}\p{N}][\p{L}\p{N} .,'/()+-]*$/u.test(trimmed)) continue;
    const term = trimmed.toLocaleLowerCase("ru");
    if (terms.size < 3) terms.add(term);
  }
  return [...terms];
}

export async function searchOffers(input: CatalogQuery, deps: CatalogDeps = {}): Promise<CatalogResult> {
  const currency = input.currency.trim().toUpperCase();
  const region = input.region.trim().toUpperCase();
  if (currency !== "KZT" || region !== "KZ") return { status: "currency", offers: [] };
  if (!Number.isSafeInteger(input.maxMinor) || input.maxMinor <= 0 || input.maxMinor > maxPriceMinor) return { status: "empty", offers: [] };
  const terms = queryTerms(input.terms);
  if (!terms.length) return { status: "empty", offers: [] };
  const endpoint = deps.endpoint ?? process.env.MARKETPLACE_API_URL;
  if (!endpoint) return { status: "unavailable", offers: [] };
  let origin: URL;
  try { origin = new URL(endpoint); } catch { return { status: "unavailable", offers: [] }; }
  if (origin.protocol !== "https:" || origin.username || origin.password || origin.port || !origin.hostname.includes(".")) {
    return { status: "unavailable", offers: [] };
  }
  const token = deps.token ?? process.env.MARKETPLACE_API_TOKEN;
  const request = deps.fetch ?? fetch;
  const now = deps.now ?? Date.now();
  const deadline = AbortSignal.timeout(4000);
  const outcomes = await Promise.allSettled(terms.map(async (term, index) => {
    const url = new URL("/api/products/search", origin);
    url.searchParams.set("q", term);
    url.searchParams.set("maxPrice", (input.maxMinor / 100).toFixed(2));
    url.searchParams.set("currency", currency);
    url.searchParams.set("region", region);
    const response = await request(url, {
      cache: "no-store", redirect: "error", signal: deadline,
      headers: { Accept: "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    });
    const data = await readBoundedJson(response);
    return {
      partial: data.partial,
      offers: data.rows.flatMap(row => {
        const offer = validateCatalogOffer(row, terms.length - index, now);
        return offer && offer.priceMinor <= input.maxMinor ? [offer] : [];
      }),
    };
  }));
  const unique = new Map<string, CatalogOffer>();
  let success = 0;
  let partial = false;
  for (const result of outcomes) {
    if (result.status === "rejected") { partial = true; continue; }
    success++;
    partial ||= result.value.partial;
    for (const offer of result.value.offers) {
      const existing = unique.get(offer.key);
      if (!existing || offer.fetchedAt > existing.fetchedAt ||
          (offer.fetchedAt === existing.fetchedAt && offer.relevance > existing.relevance)) unique.set(offer.key, offer);
    }
  }
  const offers = [...unique.values()].sort((a, b) => b.relevance - a.relevance || a.priceMinor - b.priceMinor || a.key.localeCompare(b.key)).slice(0, 90);
  return { status: success === 0 ? "unavailable" : partial ? "partial" : offers.length ? "available" : "empty", offers };
}

export function compareCatalogOffers(offers: readonly CatalogOffer[]): CatalogOffer[][] {
  const groups = new Map<string, Map<string, CatalogOffer>>();
  const rank = (a: CatalogOffer, b: CatalogOffer) =>
    Number(a.deliveryMinor === null) - Number(b.deliveryMinor === null) ||
    (a.priceMinor + (a.deliveryMinor ?? 0)) - (b.priceMinor + (b.deliveryMinor ?? 0)) ||
    (a.deliveryDays ?? 366) - (b.deliveryDays ?? 366) || a.key.localeCompare(b.key);
  for (const offer of offers) {
    if (!offer.comparisonKey) continue;
    const key = offer.currency + ":" + offer.comparisonKey;
    const byStore = groups.get(key) ?? new Map<string, CatalogOffer>();
    const previous = byStore.get(offer.marketplace);
    if (!previous || rank(offer, previous) < 0) byStore.set(offer.marketplace, offer);
    groups.set(key, byStore);
  }
  return [...groups.values()].filter(group => group.size >= 2).slice(0, 10).map(group => [...group.values()].sort(rank));
}
