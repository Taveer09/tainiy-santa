"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ProductLocale } from "../product/locale";
import { SHELL_COPY } from "../product/shell-copy";
import styles from "./postal-home.module.css";

const POST_COPY = {
  ru: {
    post: "Зимняя почта", audience: "Игра для компании", open: "Открыть письмо", close: "Перевернуть обратно",
    example: "Пример жеребьёвки", to: "Вы дарите Саше", wish: "«Хочу тёплые варежки и чай с мандарином»",
    route: ["Соберите друзей", "Вытяните имя", "Обменяйтесь подарками"],
  },
  kk: {
    post: "Қысқы пошта", audience: "Достарға арналған ойын", open: "Хатты ашу", close: "Кері аудару",
    example: "Жеребе үлгісі", to: "Сен Сашаға сыйлық бересің", wish: "«Жылы қолғап пен мандарин қосылған шай алғым келеді»",
    route: ["Достарыңды жина", "Жеребе тарт", "Сыйлық алмас"],
  },
  en: {
    post: "Winter post", audience: "A game for friends", open: "Open the letter", close: "Turn it back over",
    example: "Example draw", to: "You’re giving to Sasha", wish: "“I’d love warm mittens and tangerine tea.”",
    route: ["Gather friends", "Draw a name", "Exchange gifts"],
  },
} as const;

// Stable positions keep hydration deterministic. The three planes share the
// original pixel artwork, so no second canvas or texture download is needed.
const FLAKES = [
  [6, 13], [21, 43], [29, 8], [37, 68],
  [46, 25], [58, 4], [69, 85], [75, 19],
  [86, 57], [94, 34], [13, 75], [62, 48],
] as const;

function WinterArtwork() {
  const art = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = art.current;
    if (!node) return;
    const precision = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
    const lite = !!connection?.saveData || (memory !== undefined && memory <= 4) ||
      (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4);
    if (lite) node.dataset.lite = "";
    let visible = typeof IntersectionObserver === "undefined";
    let frame = 0;
    let x = 0, y = 0;
    const settle = () => {
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
      node.style.removeProperty("--postal-x");
      node.style.removeProperty("--postal-y");
      delete node.dataset.warmWindow;
    };
    const enabled = () => visible && !document.hidden && !reduced.matches && !lite &&
      document.documentElement.dataset.fx !== "off" && document.documentElement.dataset.motion !== "lite";
    const refresh = () => {
      if (!enabled() || !precision.matches) settle();
      node.dataset.live = visible && !document.hidden ? "yes" : "no";
    };
    const observer = typeof IntersectionObserver !== "undefined" ? new IntersectionObserver(([entry]) => {
      visible = !!entry?.isIntersecting;
      refresh();
    }) : null;
    const settings = new MutationObserver(refresh);
    observer?.observe(node);
    settings.observe(document.documentElement, { attributes: true, attributeFilter: ["data-fx", "data-motion"] });
    document.addEventListener("visibilitychange", refresh);
    precision.addEventListener("change", refresh);
    reduced.addEventListener("change", refresh);
    refresh();
    const move = (event: PointerEvent) => {
      if (!precision.matches || event.pointerType !== "mouse" || !enabled()) return;
      x = event.clientX;
      y = event.clientY;
      if (frame) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        if (!enabled()) return;
        const box = node.getBoundingClientRect();
        const shift = (v: number) => Math.max(-1, Math.min(1, v)) * 5;
        const u = (x - box.left) / Math.max(1, box.width);
        const v = (y - box.top) / Math.max(1, box.height);
        node.style.setProperty("--postal-x", shift(u * 2 - 1) + "px");
        node.style.setProperty("--postal-y", shift(v * 2 - 1) + "px");
        // A hidden little welcome: the warm window responds near the door.
        const warm = u > .34 && u < .54 && v > .46 && v < .78;
        if (warm !== (node.dataset.warmWindow !== undefined)) {
          if (warm) node.dataset.warmWindow = "";
          else delete node.dataset.warmWindow;
        }
      });
    };
    node.addEventListener("pointermove", move, { passive: true });
    node.addEventListener("pointerleave", settle);
    return () => {
      observer?.disconnect();
      settings.disconnect();
      document.removeEventListener("visibilitychange", refresh);
      precision.removeEventListener("change", refresh);
      reduced.removeEventListener("change", refresh);
      node.removeEventListener("pointermove", move);
      node.removeEventListener("pointerleave", settle);
      settle();
    };
  }, []);
  return <span className={styles.art} data-postal-art="" aria-hidden="true" ref={art}>
    <img src="/winter-postcard.png" width={260} height={160} alt="" />
    <span className={styles.air}>
      <span className={styles.lamplight} />
      <span className={styles.snow}>
        {FLAKES.map(([left, phase], index) =>
          <i key={left} data-near={index % 3 === 0 || undefined}
            style={{ left: left + "%", animationDelay: -phase / 10 + "s" }} />)}
      </span>
      <span className={styles.meteor} />
    </span>
  </span>;
}

// This teaching example is independent of session, roster and draw data.
function SamplePostcard({ locale, seal }: { locale: ProductLocale; seal: ReactNode }) {
  const [opened, setOpened] = useState(false);
  const t = POST_COPY[locale];
  return <div className={styles.stack}>
    <button type="button" className={styles.postcard} data-postcard="" aria-expanded={opened}
      aria-label={opened ? t.close : t.open} aria-controls="postcard-example" onClick={() => setOpened(value => !value)}>
      <span className={styles.front} aria-hidden="true">
        <WinterArtwork />
        <span className={styles.caption}>{t.open} <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2"><path d="M2 14 14 2M3 2h11v11" /></svg></span>
      </span>
      <span className={styles.back} aria-hidden={!opened} id="postcard-example">
        <small>{t.example}</small>
        <strong>{t.to}</strong>
        <span>{t.wish}</span>
        <span className={styles.close}>← {t.close}</span>
      </span>
      <span aria-hidden="true" className={styles.seal}>{seal}</span>
    </button>
    <span role="status" className="sr">{opened ? [t.example, t.to, t.wish].join(". ") : ""}</span>
  </div>;
}

export function PostalHome({ locale, lede, children, flake, star }: {
  locale: ProductLocale; lede: ReactNode; children: ReactNode; flake: ReactNode; star: ReactNode;
}) {
  const t = POST_COPY[locale];
  const brand = SHELL_COPY[locale].brand;
  const [first, second] = brand.split(" ");
  return <main className={"welcome " + styles.home} data-post-office="">
    <div className={styles.masthead}>{flake}{t.post}</div>
    <div className={styles.spread}>
      <section className={styles.start}>
        <div className={styles.eyebrow}>{t.audience}</div>
        <h1 className={styles.title} aria-label={brand}>{first} <span>{second}</span></h1>
        <p className="lede">{lede}</p>
        {children}
      </section>
      <SamplePostcard locale={locale} seal={star} />
    </div>
    <ol className={styles.route}>
      {t.route.map((step, i) => <li key={step}>
        <span aria-hidden="true">0{i + 1}</span>{step}
        {i !== t.route.length - 1 && <i aria-hidden="true" />}
      </li>)}
    </ol>
  </main>;
}
