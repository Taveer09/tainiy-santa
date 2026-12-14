"use client";

import { useEffect, useId, useRef, useState } from "react";
import type { ExchangeView } from "../../exchange-contracts";
import type { ProductLocale } from "../../product/locale";
import styles from "./reveal-theatre.module.css";

export const REVEAL_THEATRE_COPY = {
  ru: {
    enter: "Вскрыть праздничный конверт", replay: "Повторить раскрытие", seal: "Сломать печать",
    stage: "Письмо из зимней почты", your: "Твой Тайный Санта", route: "Маршрут подарков",
    skip: "Сразу к результату", close: "К итоговой открытке", hint: "Нажми на сургучную печать",
  },
  kk: {
    enter: "Мерекелік конвертті ашу", replay: "Ашылуды қайталау", seal: "Мөрді ашу",
    stage: "Қысқы поштадан хат", your: "Сенің Құпия Сантаң", route: "Сыйлықтар бағыты",
    skip: "Нәтижеге бірден өту", close: "Қорытынды ашықхатқа өту", hint: "Балауыз мөрді бас",
  },
  en: {
    enter: "Open the festive envelope", replay: "Replay the reveal", seal: "Break the seal",
    stage: "A letter from Winter Post", your: "Your Secret Santa", route: "Gift route",
    skip: "Skip to the result", close: "Go to the final postcard", hint: "Press the wax seal",
  },
};

function cue(detail: "seal" | "reveal") {
  window.dispatchEvent(new CustomEvent("santa:postal-cue", { detail }));
}

export function RevealTheatre({ view, locale }: {
  view: NonNullable<ExchangeView["reveal"]>; locale: ProductLocale;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const name = useRef<HTMLHeadingElement>(null);
  const seal = useRef<HTMLButtonElement>(null);
  const focusStory = useRef(false);
  const flourish = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(flourish.current), []);
  const title = useId();
  const [opened, setOpened] = useState(false);
  const [seen, setSeen] = useState(false);
  const t = REVEAL_THEATRE_COPY[locale];

  function start() {
    setOpened(false);
    try {
      dialog.current?.showModal();
      requestAnimationFrame(() => {
        if (dialog.current?.open) seal.current?.focus();
      });
    }
    catch { /* The verified result remains available inline. */ }
  }

  function openSeal() {
    if (opened) return;
    setOpened(true);
    setSeen(true);
    if (document.documentElement.dataset.fx === "off" || matchMedia("(prefers-reduced-motion: reduce)").matches) cue("reveal");
    else {
      cue("seal");
      flourish.current = window.setTimeout(() => {
        if (dialog.current?.open) cue("reveal");
      }, 180);
    }
    requestAnimationFrame(() => name.current?.focus({ preventScroll: true }));
  }

  function finish() {
    setSeen(true);
    focusStory.current = true;
    dialog.current?.close();
  }

  function restoreFocus() {
    window.clearTimeout(flourish.current);
    // Stories generation and download are never performed by the ceremony itself.
    const target = focusStory.current
      ? dialog.current?.closest(".exchange-panel")?.querySelector<HTMLElement>("[data-story-card] button, [data-story-card] a")
      : undefined;
    focusStory.current = false;
    (target ?? trigger.current)?.focus({ preventScroll: !target });
  }

  return <>
    <button type="button" ref={trigger} className={styles.entry} onClick={start} data-postal-reveal>{seen ? t.replay : t.enter}</button>
    <dialog ref={dialog} className={styles.theatre} aria-labelledby={title} data-opened={opened || undefined}
      onClose={restoreFocus}>
      <div className={styles.head}>
        <h2 id={title}>{t.stage}</h2>
        <button type="button" onClick={finish} className={styles.skip}>{opened ? t.close : t.skip}</button>
      </div>
      <div className={styles.scene}>
        <div className={styles.envelope}>
          <div className={styles.fold} aria-hidden="true" />
          <div className={styles.front} aria-hidden="true" />
          {opened ? <>
            <article className={styles.letter}>
              <span>{t.your}</span>
              <h3 tabIndex={-1} ref={name}><bdi>{view.story.santa.displayName}</bdi></h3>
            </article>
            <div className={styles.sparks} aria-hidden="true">
              {Array.from({ length: 12 }, (_, index) => <i key={index} />)}
            </div>
            <span className={styles.waxBits} aria-hidden="true"><i /><i /></span>
          </> : <button type="button" aria-label={t.seal} ref={seal} onClick={openSeal} className={styles.seal}><span aria-hidden="true">✦</span></button>}
        </div>
      </div>
      {!opened ? <p className={styles.hint}>{t.hint}</p> : <section className={styles.route} aria-label={t.route}>
        <h3>{t.route}</h3>
        <ol>{view.chain.map((edge, index) => <li key={index}>
          <bdi>{edge.from}</bdi><span aria-hidden="true"> → </span><bdi>{edge.to}</bdi>
        </li>)}</ol>
      </section>}
    </dialog>
  </>;
}
