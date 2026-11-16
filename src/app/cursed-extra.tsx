"use client";

import { useEffect, useRef, useState } from "react";
import { motionOn } from "./scene";

/* Сатанёнок-помощник: the paperclip from hell. Click him for the next piece of advice. */
const advice = [
  "Похоже, вы пишете вишлист. Помочь продать душу?",
  "Совет дня: носки — это тоже подарок. Особенно в аду.",
  "Вы не сохранили вишлист уже 0 секунд. Это подозрительно.",
  "Я вижу, кто кому дарит. Шучу. Или нет. 😈",
  "Хотите включить Comic Sans? Он уже включён.",
  "Нажмите на меня ещё раз. И ещё. И ещё.",
  "Ваш Санта уже купил подарок. Это был уголь.",
];

export function Helper() {
  const [index, setIndex] = useState(0);
  const [hidden, setHidden] = useState(false);
  if (hidden) return null;
  return <aside className="imp" aria-label="Сатанёнок-помощник">
    <p className="imp-bubble">{advice[index]}</p>
    <button type="button" className="imp-face" aria-label="Следующий совет" onClick={() => setIndex(next => (next + 1) % advice.length)}>😈</button>
    <button type="button" className="imp-close" onClick={() => setHidden(true)}>скрыть (до перезагрузки)</button>
  </aside>;
}

/* A prize popup whose close button runs away three times before it gives up. */
export function Prize() {
  const [open, setOpen] = useState(false);
  const [escapes, setEscapes] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  useEffect(() => {
    const timer = setTimeout(() => setOpen(true), 4000);
    return () => clearTimeout(timer);
  }, []);
  if (!open) return null;
  const run = () => {
    if (escapes >= 3 || !motionOn()) return;
    setEscapes(count => count + 1);
    setOffset({ x: Math.round(Math.random() * 160 - 80), y: Math.round(Math.random() * -90) });
  };
  return <div className="prize" role="dialog" aria-label="Поздравляем">
    <p className="prize-title">🎉 ПОЗДРАВЛЯЕМ!!! 🎉</p>
    <p>Вы <b>1 000 000-й</b> посетитель Ада!</p>
    <p>Ваш приз: <b>вечность</b> и <b>б/у телефон Nokia 3310</b>.</p>
    <p className="prize-small">Чтобы забрать приз, отправьте СМС с текстом «ДУША» на номер 666.</p>
    <button type="button" className="prize-close" style={{ transform: `translate(${offset.x}px, ${offset.y}px)` }}
      onPointerEnter={event => { if (event.pointerType === "mouse") run(); }}
      onClick={() => setOpen(false)}>{escapes >= 3 ? "ладно, закрыть" : "✖ закрыть"}</button>
  </div>;
}

/* The tab begs you to come back. */
export function NeedyTab() {
  const original = useRef("");
  useEffect(() => {
    original.current = document.title;
    let timer = 0;
    const lines = ["🔥 ВЕРНИСЬ 🔥", "😈 МЫ СКУЧАЕМ 😈", "💀 ТВОЙ ВИШЛИСТ ОДИНОК 💀"];
    const change = () => {
      clearInterval(timer);
      if (!document.hidden) { document.title = original.current; return; }
      let step = 0;
      timer = window.setInterval(() => { document.title = lines[step++ % lines.length]; }, 1200);
    };
    document.addEventListener("visibilitychange", change);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", change); };
  }, []);
  return null;
}

/* Clicking anywhere explodes into skulls. */
export function SkullBurst() {
  useEffect(() => {
    const burst = (event: PointerEvent) => {
      if (!motionOn()) return;
      for (let index = 0; index < 7; index++) {
        const skull = document.createElement("span");
        skull.className = "burst";
        skull.textContent = index % 3 ? "💀" : "🔥";
        skull.style.left = event.clientX + "px";
        skull.style.top = event.clientY + "px";
        const angle = index / 7 * Math.PI * 2;
        skull.style.setProperty("--x", Math.round(Math.cos(angle) * 70) + "px");
        skull.style.setProperty("--y", Math.round(Math.sin(angle) * 70) + "px");
        document.body.append(skull);
        setTimeout(() => skull.remove(), 700);
      }
    };
    addEventListener("pointerdown", burst);
    return () => removeEventListener("pointerdown", burst);
  }, []);
  return null;
}
