"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { ProductPreviewData, ProductPreviewResult } from "../../server/market/preview-types";

export type { ProductPreviewData };
type Locale = "ru" | "kk" | "en";
const copy = {
  ru: {
    look: "Подставить по ссылке", loading: "Проверяем ссылку…", use: "Подставить название", no: "На странице не нашлось данных о товаре. Можно заполнить идею вручную.",
    offline: "Не удалось прочитать страницу. Можно заполнить идею вручную.", photo: "Фото в магазине", found: "Данные со страницы магазина", saved: "Название добавлено в черновик",
  },
  kk: {
    look: "Сілтемеден толтыру", loading: "Сілтеме тексерілуде…", use: "Атауын қолдану", no: "Беттен тауар деректері табылмады. Қолмен толтыра аласың.",
    offline: "Бетті оқу мүмкін болмады. Қолмен толтыра аласың.", photo: "Дүкендегі сурет", found: "Дүкен бетіндегі деректер", saved: "Атауы нобайға енгізілді",
  },
  en: {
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
  | { url: string; status: "loading" | "empty" | "unavailable" }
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
    } catch {
      if (version === serial.current) setState({ url: forUrl, status: "unavailable" });
    }
  }, [request]);
  useEffect(() => {
    if (source === original.current || !possible(source)) return () => { serial.current++; };
    pendingTimer.current = window.setTimeout(() => void lookup(source), 700);
    return () => { serial.current++; window.clearTimeout(pendingTimer.current); };
  }, [source, lookup]);
  if (!possible(source)) return null;
  const active = state?.url === source ? state : null;
  const product = active?.status === "found" || active?.status === "applied" ? active.product : null;
  const note = active?.status === "loading" ? t.loading : active?.status === "empty" ? t.no :
    active?.status === "unavailable" ? t.offline : active?.status === "applied" ? t.saved : product ? t.found : "";
  return <div data-testid="product-preview">
    {(active?.status !== "found" && active?.status !== "applied") && <button type="button" className="quiet" disabled={active?.status === "loading"} aria-controls={previewId} onClick={() => void lookup(source)}>{t.look}</button>}
    <p id={previewId} role="status" className="meta">{note}</p>
    {product && <div>
      <p>{[product.title, product.store, formatPrice(product, locale)].filter(Boolean).join(" · ")}</p>
      <div className="row">
        {canApply && product.title && <button type="button" className="quiet" onClick={() => {
          onApply(product);
          setState({ url: source, status: "applied", product });
        }}>{t.use}</button>}
        {product.imageUrl && <a href={product.imageUrl} target="_blank" rel="noopener noreferrer nofollow">{t.photo} ↗</a>}
      </div>
    </div>}
  </div>;
}
