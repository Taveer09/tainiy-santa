"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import { RequestError } from "../request";
import style from "./market.module.css";
import type { ProductPreviewData, ProductPreviewResult } from "../../server/market/preview-types";

export type { ProductPreviewData };
type Locale = "ru" | "kk" | "en";
const copy = {
  ru: {
    invalid: "Вставь полную ссылку на товар с https:// или http:// без логина и пароля.",
    blocked: "Эту ссылку нельзя проверить. Заполни название вручную.", rate: "Много проверок подряд. Повтори через минуту или впиши название.",
    keep: "Твоё название не изменилось. Чтобы взять название из магазина, очисти поле выше.",
    preview: "Цена и фото только для сверки. В вишлисте останутся название, ссылка и заметка.",
    connection: "Нет сети. Можно указать название вручную и сохранить после подключения.",
    look: "Подставить по ссылке", loading: "Проверяем ссылку…", use: "Подставить название", no: "На странице не нашлось данных о товаре. Можно заполнить идею вручную.",
    offline: "Не удалось прочитать страницу. Можно заполнить идею вручную.", photo: "Фото в магазине", found: "Данные со страницы магазина", saved: "Название добавлено в черновик",
  },
  kk: {
    invalid: "Тауардың https:// не http:// деп басталатын толық сілтемесін логин мен құпиясөзсіз енгіз.",
    blocked: "Бұл сілтемені тексеру мүмкін емес. Атауын қолмен жаз.", rate: "Тексеру тым көп. Бір минуттан кейін қайтала немесе атауын өзің жаз.",
    keep: "Жазған атауың өзгермеді. Дүкендегі атауды алу үшін жоғарыдағы жолды тазала.",
    preview: "Баға мен сурет тек тексеруге арналған. Тізімде атауы, сілтемесі мен жазба қалады.",
    connection: "Желі жоқ. Атауын қолмен жазып, интернетке қосылған соң сақтай аласың.",
    look: "Сілтемеден толтыру", loading: "Сілтеме тексерілуде…", use: "Атауын қолдану", no: "Беттен тауар деректері табылмады. Қолмен толтыра аласың.",
    offline: "Бетті оқу мүмкін болмады. Қолмен толтыра аласың.", photo: "Дүкендегі сурет", found: "Дүкен бетіндегі деректер", saved: "Атауы нобайға енгізілді",
  },
  en: {
    invalid: "Paste a complete https:// or http:// product link without a username or password.",
    blocked: "This link cannot be checked. Enter the title yourself.", rate: "Too many checks. Try again in a minute or enter the title manually.",
    keep: "Your title was not changed. Clear the field above to use the shop’s title.",
    preview: "The photo and price are for reference only. The wishlist stores the title, link and note.",
    connection: "You’re offline. Enter a title manually and save it when you reconnect.",
    look: "Look up this link", loading: "Checking the link…", use: "Use this title", no: "No product details were found. You can fill in the idea yourself.",
    offline: "Could not read the page. You can fill in the idea yourself.", photo: "Photo at the shop", found: "Details from the shop page", saved: "Title added to the draft",
  },
} as const;

function possible(value: string) {
  try {
    const url = new URL(value);
    return (url.protocol === "https:" || url.protocol === "http:") && !url.username && !url.password;
  } catch { return false; }
}
function formatPrice(data: ProductPreviewData, locale: Locale) {
  if (data.priceMinor === null || !data.currency) return "";
  const formatter = new Intl.NumberFormat(locale, { style: "currency", currency: data.currency });
  const places = formatter.resolvedOptions().maximumFractionDigits ?? 2;
  return formatter.format(data.priceMinor / 10 ** places);
}
type State =
  | { url: string; status: "loading" | "empty" | "unavailable" | "blocked" | "rate" | "connection" }
  | { url: string; status: "found" | "applied"; product: ProductPreviewData };

export function ProductPreview({ url, request, onApply, canApply = true, locale = "ru" }: {
  url: string;
  request: (path: string, method?: string, body?: unknown) => Promise<unknown>;
  onApply: (preview: ProductPreviewData) => void;
  locale?: Locale;
  canApply?: boolean;
}) {
  const source = url.trim();
  const t = copy[locale];
  const previewId = useId();
  const original = useRef(source);
  const serial = useRef(0);
  const pendingTimer = useRef<number | undefined>(undefined);
  const [state, setState] = useState<State | null>(null);
  const lookup = useCallback(async (forUrl: string) => {
    window.clearTimeout(pendingTimer.current);
    pendingTimer.current = undefined;
    const version = ++serial.current;
    setState({ url: forUrl, status: "loading" });
    try {
      const response = await request("market/preview", "POST", { url: forUrl }) as ProductPreviewResult;
      if (version !== serial.current) return;
      if (response.status === "found") setState({ url: forUrl, status: "found", product: response.product });
      else setState({ url: forUrl, status: response.status === "empty" ? "empty" : "unavailable" });
    } catch (cause) {
      const code = cause instanceof RequestError ? cause.status : 0;
      if (version === serial.current) setState({ url: forUrl, status: !navigator.onLine ? "connection" :
        code === 400 ? "blocked" : code === 429 ? "rate" : "unavailable" });
    }
  }, [request]);
  useEffect(() => {
    if (source === original.current || !possible(source)) {
      setState(null);
      return () => { serial.current++; };
    }
    pendingTimer.current = window.setTimeout(() => void lookup(source), 700);
    return () => { serial.current++; window.clearTimeout(pendingTimer.current); };
  }, [source, lookup]);
  if (!possible(source)) return source ? <p className={style.preview} role="status" data-kind="info">{t.invalid}</p> : null;
  const active = state?.url === source ? state : null;
  const product = active?.status === "found" || active?.status === "applied" ? active.product : null;
  const applied = active?.status === "applied" && !canApply;
  const note = !active ? "" : active.status === "loading" ? t.loading : active.status === "empty" ? t.no :
    active.status === "unavailable" ? t.offline : active.status === "blocked" ? t.blocked :
    active.status === "connection" ? t.connection : active.status === "rate" ? t.rate : applied ? t.saved : t.found;
  return <div data-testid="product-preview" className={style.preview}>
    {(active?.status !== "found" && active?.status !== "applied") && <button type="button" className="quiet" disabled={active?.status === "loading"} aria-controls={previewId} onClick={() => void lookup(source)}>{t.look}</button>}
    <p id={previewId} role="status" data-kind={applied ? "ok" : "info"} aria-busy={active?.status === "loading"}>{note}</p>
    {product && <div>
      <p>{[product.title, product.store, formatPrice(product, locale)].filter(Boolean).join(" · ")}</p>
      {!canApply && !applied && product.title && <p>{t.keep}</p>}
      {(product.priceMinor !== null || product.imageUrl) && <p>{t.preview}</p>}
      <div className={style.actions}>
        {canApply && product.title && <button type="button" className="quiet" onClick={() => {
          onApply(product);
          setState({ url: source, status: "applied", product });
        }}>{t.use}</button>}
        {product.imageUrl && <a href={product.imageUrl} target="_blank" rel="noopener noreferrer nofollow">{t.photo} ↗</a>}
      </div>
    </div>}
  </div>;
}
