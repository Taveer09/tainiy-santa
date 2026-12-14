"use client";

import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { PRODUCT_LOCALES, LOCALE_STORAGE_KEY, isProductLocale, type ProductLocale } from "../product/locale";

type LocaleState = { locale: ProductLocale; setLocale: (value: ProductLocale) => void };
const LocaleContext = createContext<LocaleState>({ locale: "ru", setLocale: () => {} });
const LABELS = { ru: "Язык", kk: "Тіл", en: "Language" };

export function ProductLocaleProvider({ children }: { children: ReactNode }) {
  const [locale, update] = useState<ProductLocale>("ru");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LOCALE_STORAGE_KEY);
      if (isProductLocale(saved)) update(saved);
    } catch { /* An unavailable storage does not prevent changing the language. */ }
    const onStorage = (event: StorageEvent) => {
      if (event.key === LOCALE_STORAGE_KEY) update(isProductLocale(event.newValue) ? event.newValue : "ru");
    };
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, []);
  useEffect(() => { document.documentElement.lang = locale; }, [locale]);
  function setLocale(value: ProductLocale) {
    update(value);
    try { localStorage.setItem(LOCALE_STORAGE_KEY, value); } catch { /* Keep this visit's choice. */ }
  }
  return <LocaleContext.Provider value={{ locale, setLocale }}>{children}</LocaleContext.Provider>;
}

export function useProductLocale() {
  return useContext(LocaleContext);
}

export function ProductLanguage() {
  const { locale, setLocale } = useProductLocale();
  return <label className="hint">
    <span className="sr">{LABELS[locale]}</span>
    <select aria-label={LABELS[locale]} value={locale} onChange={event => {
      if (isProductLocale(event.currentTarget.value)) setLocale(event.currentTarget.value);
    }} style={{ color: "var(--ink)", background: "var(--field)", border: "1px solid var(--rule-hi)", borderRadius: 4, padding: ".35rem .45rem", minHeight: 44, font: "inherit" }}>
      {PRODUCT_LOCALES.map(code => <option key={code} value={code} lang={code}>{code.toUpperCase()}</option>)}
    </select>
  </label>;
}
