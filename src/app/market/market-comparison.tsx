"use client";

import { useId, useRef, useState } from "react";
import { RequestError } from "../request";
import style from "./market.module.css";
import type { CatalogOffer, CatalogResult } from "../../server/market/catalog";

const strings = {
  ru: { example: "Например, блокнот А5", intro: "Ищи конкретный товар по названию. Лимит касается цены без доставки.",
    badTerm: "Укажи название от двух символов, а не ссылку.", badPrice: "Введи сумму больше нуля в тенге.",
    total: "С доставкой", over: "Выше лимита с доставкой", checked: "Обновлено", retry: "Повторить поиск",
    offline: "Нет сети. Запрос сохранён в этой форме.", denied: "Войди в комнату, чтобы повторить поиск.",
    slow: "Слишком много запросов. Повтори через минуту.",
    title: "Сравнить в магазинах", item: "Что ищем", budget: "Лимит, ₸", find: "Найти предложения", pending: "Ищем предложения…",
    privacy: "В каталог отправится только этот поисковый запрос и лимит, без данных участников.",
    delivery: "Доставка", unknown: "Доставка неизвестна", exact: "Один и тот же товар", also: "Другие предложения",
    available: "Цены из каталога. Проверь их перед покупкой.", partial: "Часть каталога не ответила.", empty: "В каталоге нет подходящих предложений.",
    unavailable: "Каталог недоступен. Продолжай выбирать по идеям выше.", currency: "Каталог доступен только для Казахстана и цен в тенге." },
  kk: { example: "Мысалы, A5 дәптері", intro: "Нақты тауарды атауы бойынша ізде. Баға шегіне жеткізу кірмейді.",
    badTerm: "Сілтеме емес, кемінде екі таңбалы атау жаз.", badPrice: "Нөлден үлкен соманы теңгемен енгіз.",
    total: "Жеткізумен бірге", over: "Жеткізуді қосқанда шектен асады", checked: "Жаңартылды", retry: "Қайта іздеу",
    offline: "Желі жоқ. Сұрауың осы жолда сақталды.", denied: "Қайта іздеу үшін бөлмеге кір.",
    slow: "Сұрау тым көп. Бір минуттан кейін қайтала.",
    title: "Дүкендерді салыстыру", item: "Не іздейміз", budget: "Шек, ₸", find: "Ұсыныстарды табу", pending: "Ұсыныстар ізделуде…",
    privacy: "Каталогқа тек іздеу сұрауы мен шегі жіберіледі, қатысушылардың деректері жіберілмейді.",
    delivery: "Жеткізу", unknown: "Жеткізу құны белгісіз", exact: "Бірдей тауар", also: "Басқа ұсыныстар",
    available: "Каталогтағы бағалар. Сатып аларда тексер.", partial: "Каталогтың бір бөлігі жауап бермеді.", empty: "Каталогта сәйкес ұсыныстар жоқ.",
    unavailable: "Каталог қолжетімсіз. Жоғарыдағы идеяларды қолдана аласың.", currency: "Каталог тек Қазақстанға және теңгедегі бағаларға қолжетімді." },
  en: { example: "For example, A5 notebook", intro: "Search for a specific product by name. The price limit excludes delivery.",
    badTerm: "Enter a name with at least two characters, not a link.", badPrice: "Enter a positive amount in tenge.",
    total: "With delivery", over: "Over your limit with delivery", checked: "Updated", retry: "Retry search",
    offline: "You’re offline. Your search is still in the form.", denied: "Sign in to the room to search again.",
    slow: "Too many searches. Try again in a minute.",
    title: "Compare shops", item: "What to look for", budget: "Limit, ₸", find: "Find offers", pending: "Looking for offers…",
    privacy: "Only these search terms and this limit are sent to the catalogue, never participant details.",
    delivery: "Delivery", unknown: "Delivery cost unknown", exact: "Same product variant", also: "Other offers",
    available: "Catalogue prices. Check again before buying.", partial: "Part of the catalogue did not respond.", empty: "No suitable offers in the catalogue.",
    unavailable: "Catalogue unavailable. You can still use the ideas above.", currency: "The catalogue only supports Kazakhstan and prices in tenge." },
} as const;
const storeLabels: Record<string, string> = { kaspi: "Kaspi", ozon: "Ozon", wildberries: "Wildberries" };
type Result = CatalogResult & { comparisons: CatalogOffer[][] };
type Locale = keyof typeof strings;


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
  const [failure, setFailure] = useState<"offline"|"denied"|"slow"|"unavailable">();
  const hintId = useId();
  const amount = budget.trim().replace(/[ \u00a0\u202f]/g, "");
  const minor = /^\d{1,10}(?:[,.]\d{1,2})?$/.test(amount) ? Math.round(Number(amount.replace(",", ".")) * 100) : 0;
  const validPrice = minor > 0 && minor <= 100_000_000_000;
  const validTerm = /^[\p{L}\p{N}][\p{L}\p{N} .,'/()+-]*$/u.test(term.trim()) && term.trim().length >= 2;
  const reset = () => { setResult(null); setFailure(undefined); };
  const money = new Intl.NumberFormat(locale, { style: "currency", currency: "KZT", minimumFractionDigits: 0 });
  const time = new Intl.DateTimeFormat(locale,{ dateStyle: "short", timeStyle: "short" });
  const items = (group: CatalogOffer[]) => <ul className="wishes">{group.map(item => {
    const total = item.deliveryMinor === null ? null : item.priceMinor + item.deliveryMinor;
    return <li key={item.key}>
      <a href={item.url} target="_blank" rel="noopener noreferrer nofollow">{item.title} ↗</a>
      <p>{storeLabels[item.marketplace] ?? item.marketplace} · {money.format(item.priceMinor / 100)}
        {" · "}{item.deliveryMinor === null ? t.unknown : t.delivery + ": " + money.format(item.deliveryMinor / 100)}</p>
      {total !== null && <strong>{t.total}: {money.format(total / 100)}{total > minor && " · " + t.over}</strong>}
      <small>{t.checked}: <time dateTime={item.fetchedAt}>{time.format(new Date(item.fetchedAt))}</time></small>
    </li>;
  })}</ul>;
  const ordered = (result?.comparisons ?? []).slice(0, 5);
  const grouped = new Set(ordered.flat().map(offer => offer.key));
  const remaining = (result?.offers ?? []).filter(offer => !grouped.has(offer.key)).slice(0, 10);
  const limited = result?.status === "unavailable" || !!failure;
  return <details className={"sheet "+style.market} data-testid="market-comparison">
    <summary>{t.title}</summary>
    <p>{t.intro}</p>
    <form onSubmit={async event => {
      event.preventDefault();
      if (!validTerm || !validPrice || inFlight.current) return;
      inFlight.current = true;
      setBusy(true);
      reset();
      try {
        setResult(await request("market/compare", "POST", { term: term.trim(), maxMinor: minor, currency: "KZT", region: "KZ" }) as Result);
      } catch (cause) {
        const code = cause instanceof RequestError ? cause.status : 0;
        setFailure(!navigator.onLine ? "offline" : code === 429 ? "slow" :
          [401,403,404,410].includes(code) ? "denied" : "unavailable");
      } finally { inFlight.current = false; setBusy(false); }
    }}>
      <fieldset disabled={busy}>
        <div className={style.filters}>
          <label>{t.item}<input value={term} maxLength={96} placeholder={t.example} aria-invalid={!!term && !validTerm}
            aria-describedby={hintId} onChange={event => { reset(); setTerm(event.currentTarget.value); }} /></label>
          <label>{t.budget}<input inputMode="decimal" value={budget} maxLength={16} placeholder="5 000" aria-invalid={!!budget && !validPrice}
            aria-describedby={hintId} onChange={event => { reset(); setBudget(event.currentTarget.value); }} /></label>
        </div>
        <p id={hintId}>{term && !validTerm ? t.badTerm : budget && !validPrice ? t.badPrice : t.privacy}</p>
        <button className="primary" disabled={!validTerm || !validPrice || busy}>{limited ? t.retry : t.find}</button>
      </fieldset>
    </form>
    <p role="status" data-kind="info" aria-busy={busy}>{busy ? t.pending : failure ? t[failure] : result ? t[result.status] : ""}</p>
    {ordered.map(group => <details key={group[0]?.comparisonKey}><summary>{t.exact} · {group[0]?.title}</summary>{items(group)}</details>)}
    {remaining.length > 0 && <details open={ordered.length === 0}><summary>{t.also}</summary>{items(remaining)}</details>}
  </details>;
}
