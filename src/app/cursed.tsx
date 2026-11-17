"use client";

import { useEffect } from "react";
import { motionOn } from "./scene";

/* Hell edition: a 2003 homepage banner, a fire trail behind the cursor and a visitor counter that never changes. */
export function Marquee() {
  const text = "🔥 ДОБРО ПОЖАЛОВАТЬ В АД 🔥 ВЫ 666-Й ПОСЕТИТЕЛЬ — ВЫ ВЫИГРАЛИ ВЕЧНОСТЬ!!! 🔥 НЕ ЗАПОЛНИШЬ ВИШЛИСТ — ПОЛУЧИШЬ НОСКИ 🔥 САЙТ ЛУЧШЕ ВСЕГО СМОТРЕТЬ В INTERNET EXPLORER 6 НА МОНИТОРЕ 800×600 🔥 ХО-ХО-ХО-ХО-ХА-ХА-ХА 😈 ";
  return <div className="marquee" aria-hidden="true"><span>{text.repeat(3)}</span></div>;
}

export function Counter() {
  return <div className="hell-footer" aria-hidden="true">
    <span className="construction">⚠ САЙТ В РАЗРАБОТКЕ С 666 ГОДА ⚠</span>
    <span className="counter">Посетителей: <b>000666</b></span>
    <span className="webring">« пред · 🔥 АДСКОЕ КОЛЬЦО САЙТОВ 🔥 · след »</span>
  </div>;
}

const sparks = ["🔥", "🔥", "🔥", "💀", "😈", "✨"];

export function FireTrail() {
  useEffect(() => {
    let last = 0;
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse" || !motionOn() || event.timeStamp - last < 35) return;
      last = event.timeStamp;
      const spark = document.createElement("span");
      spark.className = "spark";
      spark.textContent = sparks[Math.floor(Math.random() * sparks.length)];
      spark.style.left = event.clientX + "px";
      spark.style.top = event.clientY + "px";
      spark.style.setProperty("--drift", (Math.random() * 40 - 20).toFixed(0) + "px");
      document.body.append(spark);
      setTimeout(() => spark.remove(), 900);
    };
    addEventListener("pointermove", move);
    return () => removeEventListener("pointermove", move);
  }, []);
  return null;
}
