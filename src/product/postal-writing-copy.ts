import type { ProductLocale } from "./locale";

// Keep the postal surface copy separate from the legacy board and exchange UI.
export const POSTAL_WRITING_COPY = {
  ru: {
    letter: "Письмо с пожеланиями",
    notes: "Пометки для Санты",
    mail: "Почтовый ящик пока пуст",
    chooseEnvelope: "К конвертам",
  },
  kk: {
    letter: "Тілектер хаты",
    notes: "Сантаға ескертпе",
    mail: "Пошта жәшігі әзірге бос",
    chooseEnvelope: "Конверттерге өту",
  },
  en: {
    letter: "Wishlist letter",
    notes: "Notes for Santa",
    mail: "Your mailbox is empty",
    chooseEnvelope: "Browse envelopes",
  },
} satisfies Record<ProductLocale, Record<"letter" | "notes" | "mail" | "chooseEnvelope", string>>;
