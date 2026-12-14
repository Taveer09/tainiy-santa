"use client";

import { useRef, useState } from "react";
import type { CatalogOffer, CatalogResult } from "../../server/market/catalog";

const strings = {
  ru: { title: "Сравнить в магазинах", item: "Что ищем", budget: "Лимит, ₸", find: "Найти предложения", pending: "Ищем предложения…",
    privacy: "В каталог отправится только этот поисковый запрос и лимит, без данных участников.",
    delivery: "Доставка", unknown: "Доставка неизвестна", exact: "Один и тот же товар", also: "Другие предложения",
    available: "Актуальные предложения из каталога.", partial: "Часть каталога не ответила.", empty: "В каталоге нет подходящих предложений.",
    unavailable: "Каталог временно недоступен.", currency: "Каталог доступен только для Казахстана и цен в тенге." },
  kk: { title: "Дүкендерді салыстыру", item: "Не іздейміз", budget: "Шек, ₸", find: "Ұсыныстарды табу", pending: "Ұсыныстар ізделуде…",
    privacy: "Каталогқа тек іздеу сұрауы мен шегі жіберіледі, қатысушылардың деректері жіберілмейді.",
    delivery: "Жеткізу", unknown: "Жеткізу құны белгісіз", exact: "Бірдей тауар", also: "Басқа ұсыныстар",
    available: "Каталогтағы өзекті ұсыныстар.", partial: "Каталогтың бір бөлігі жауап бермеді.", empty: "Каталогта сәйкес ұсыныстар жоқ.",
    unavailable: "Каталог уақытша қолжетімсіз.", currency: "Каталог тек Қазақстанға және теңгедегі бағаларға қолжетімді." },
  en: { title: "Compare shops", item: "What to look for", budget: "Limit, ₸", find: "Find offers", pending: "Looking for offers…",
    privacy: "Only these search terms and this limit are sent to the catalogue, never participant details.",
    delivery: "Delivery", unknown: "Delivery cost unknown", exact: "Same product variant", also: "Other offers",
    available: "Current offers from the catalogue.", partial: "Part of the catalogue did not respond.", empty: "No suitable offers in the catalogue.",
    unavailable: "The catalogue is temporarily unavailable.", currency: "The catalogue only supports Kazakhstan and prices in tenge." },
} as const;
const storeLabels: Record<string, string> = { kaspi: "Kaspi", ozon: "Ozon", wildberries: "Wildberries" };
type Result = CatalogResult & { comparisons: CatalogOffer[][] };
type Locale = keyof typeof strings;
const unavailable: Result = { status: "unavailable", comparisons: [], offers: [] };

export function MarketComparison({ request, locale = "ru" }: {
  request: (path: string, method?: string, body?: unknown) => Promise<unknown>;
  locale?: Locale;
}) {
  const t = strings[locale];
  const [term, setTerm] = useState("");
  const [budget, setBudget] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const inFlight = useRef(false);
  const minor = /^\d{1,9}(?:[,.]\d{1,2})?$/.test(budget) ? Math.round(Number(budget.replace(",", ".")) * 100) : 0;
  const searchable = /^[\p{L}\p{N}][\p{L}\p{N} .,'/()+-]*$/u.test(term.trim()) && term.trim().length >= 2 && minor > 0;
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "KZT" });
  const items = (group: CatalogOffer[]) => <ul className="wishes">{group.map(item => <li key={item.key}>
    <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">{item.title} ↗</a>
    <p className="meta">{storeLabels[item.marketplace] ?? item.marketplace} · {money.format(item.priceMinor / 100)} · {
      item.deliveryMinor === null ? t.unknown : t.delivery + ": " + money.format(item.deliveryMinor / 100)
    }</p>
  </li>)}</ul>;
  const ordered = (result?.comparisons ?? []).slice(0, 5);
  const grouped = new Set(ordered.flat().map(offer => offer.key));
  const remaining = (result?.offers ?? []).filter(offer => !grouped.has(offer.key)).slice(0, 10);
  return <details className="sheet" data-testid="market-comparison">
    <summary>{t.title}</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!searchable || inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      setResult(null);
      try {
        setResult(await request("market/compare", "POST", { term: term.trim(), maxMinor: minor, currency: "KZT", region: "KZ" }) as Result);
      } catch { setResult(unavailable); }
      finally { inFlight.current = false; setBusy(false); }
    }}>
      <fieldset disabled={busy}>
        <label>{t.item}<input value={term} maxLength={96} onChange={event => { setResult(null); setTerm(event.currentTarget.value); }} /></label>
        <label>{t.budget}<input inputMode="decimal" value={budget} maxLength={12} onChange={event => { setResult(null); setBudget(event.currentTarget.value); }} /></label>
        <p className="meta">{t.privacy}</p>
        <button className="primary" disabled={!searchable || busy}>{t.find}</button>
      </fieldset>
    </form>
    <p role="status" className="meta">{busy ? t.pending : result ? t[result.status] : ""}</p>
    {ordered.map(group => <details key={group[0]?.comparisonKey}><summary>{t.exact} · {group[0]?.title}</summary>{items(group)}</details>)}
    {remaining.length > 0 && <details open={ordered.length === 0}><summary>{t.also}</summary>{items(remaining)}</details>}
  </details>;
}
