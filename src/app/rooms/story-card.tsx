"use client";

import { useEffect, useState } from "react";
import { useProductLocale } from "../locale";
import { STORY_HEIGHT, STORY_WIDTH, paintStoryCard, storyCardText, type StoryCardFields } from "../../product/story-card";

const COPY = {
  ru: { prepare: "Подготовить карточку для Stories", busy: "Готовим карточку…", download: "Скачать карточку", share: "Поделиться карточкой",
    error: "Не удалось подготовить карточку. Попробуй ещё раз.", shareError: "Не получилось поделиться. Карточку можно скачать." },
  kk: { prepare: "Stories үшін ашықхат дайындау", busy: "Ашықхат дайындалып жатыр…", download: "Ашықхатты жүктеу", share: "Ашықхатпен бөлісу",
    error: "Ашықхат дайындалмады. Қайта көріңіз.", shareError: "Бөлісу мүмкін болмады. Ашықхатты жүктеп алуға болады." },
  en: { prepare: "Make a Stories card", busy: "Preparing your card…", download: "Download card", share: "Share card",
    error: "Couldn't make the card. Try again.", shareError: "Couldn't share the card. You can download it instead." },
};

export function StoryCard({ data }: { data: StoryCardFields }) {
  const { locale } = useProductLocale();
  const copy = COPY[locale];
  const [image, setImage] = useState<{ src: string; file: File; key: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"generate" | "share" | null>(null);
  const viewKey = JSON.stringify([locale, data.revealedAt, data.groupName, data.me.displayName, data.santa.displayName, data.guess]);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.src); }, [image]);
  const active = image?.key === viewKey ? image : null;

  async function prepare() {
    setBusy(true);
    setError(null);
    try {
      const root = getComputedStyle(document.documentElement);
      const token = (name: string, fallback: string) => root.getPropertyValue(name).trim() || fallback;
      const style = {
        display: token("--font-display", "monospace"), mono: token("--font-mono", "monospace"),
        hand: token("--font-hand", "cursive"), shell: token("--night", "#0b0e11"),
        paper: token("--sheet", "#f6f3ea"), ink: token("--sheet-ink", "#25222b"),
        wax: token("--wax", "#b3332e"), accent: token("--amber", "#f2c14e"),
      };
      const text = storyCardText(data, locale);
      let fontTimer: number | undefined;
      try {
        await Promise.race([
          Promise.allSettled([
            ["700 80px " + style.display, text.brand + text.result],
            ["500 48px " + style.mono, text.group + text.to],
            ["700 134px " + style.hand, text.from + text.greeting],
          ].map(async ([spec, sample]) => { await document.fonts?.load(spec, sample); })),
          new Promise<void>(resolve => { fontTimer = window.setTimeout(resolve, 500); }),
        ]);
      } finally {
        if (fontTimer !== undefined) window.clearTimeout(fontTimer);
      }
      const canvas = document.createElement("canvas");
      canvas.width = STORY_WIDTH;
      canvas.height = STORY_HEIGHT;
      const context = canvas.getContext("2d");
      if (!context) throw new Error("Canvas unavailable");
      paintStoryCard(context, text, style);
      const png = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, "image/png"));
      if (!png) throw new Error("PNG unavailable");
      const file = new File([png], "tainiy-santa-story.png", { type: "image/png" });
      setImage({ src: URL.createObjectURL(file), file, key: viewKey });
    } catch { setError("generate"); }
    finally { setBusy(false); }
  }
  let canShare = false;
  try { canShare = !!active && !!navigator.canShare?.({ files: [active.file] }); } catch { /* File sharing is optional. */ }

  return <div className="room-actions" data-story-card>
    {!active ? <button type="button" className="primary" disabled={busy} onClick={() => void prepare()}>
      {busy ? copy.busy : copy.prepare}
    </button> : <>
      <a className="room-link primary" href={active.src} download={active.file.name}>{copy.download}</a>
      {canShare && <button type="button" onClick={() => {
        setError(null);
        void navigator.share({ files: [active.file] }).catch(cause => {
          if (!(cause instanceof DOMException) || cause.name !== "AbortError") setError("share");
        });
      }}>{copy.share}</button>}
    </>}
    {error && <p className="error" role="alert">{error === "share" ? copy.shareError : copy.error}</p>}
  </div>;
}
