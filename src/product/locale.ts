export const PRODUCT_LOCALES = ["ru", "kk", "en"] as const;
export type ProductLocale = (typeof PRODUCT_LOCALES)[number];
export const LOCALE_STORAGE_KEY = "santa:locale";

export function isProductLocale(value: unknown): value is ProductLocale {
  return typeof value === "string" && (PRODUCT_LOCALES as readonly string[]).includes(value);
}
export const LOCALE_TAG: Record<ProductLocale, string> = { ru: "ru-RU", kk: "kk-KZ", en: "en-GB" };
