"use client";

import { flushSync } from "react-dom";

export type PostalCue = "paper" | "open" | "seal" | "type" | "send" | "receive" | "bell" | "reveal";
export function signalPostalCue(cue: PostalCue) {
  if (!document.hidden) window.dispatchEvent(new CustomEvent("santa:postal-cue", { detail: cue }));
}

export function postalMotion() {
  return !document.hidden && document.documentElement.dataset.fx !== "off" &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches;
}

let active: Animation | undefined;

export function postalTransition(update: () => void, kind: "letter" | "counter") {
  active?.cancel();
  document.querySelector(".postal-motion-echo")?.remove();
  if (!postalMotion() || document.documentElement.dataset.motion === "lite") {
    update();
    return;
  }
  const paper = document.querySelector<HTMLElement>("[data-postal-reading] article.letter");
  const from = kind === "letter" ? paper ?? document.querySelector<HTMLElement>("[data-opening] .env") : null;
  const origin = from?.getBoundingClientRect();
  // Commit before painting an effect. A fullscreen browser snapshot can
  // suppress clicks while decoding an old view, so nothing takes that layer.
  flushSync(update);
  if (kind === "counter") {
    const heading = document.querySelector<HTMLElement>("[data-postal-board] .detail h1, [data-ux-dashboard] h2");
    if (heading?.animate) active = heading.animate(
      [{ opacity: .6, transform: "translateX(-7px)" }, { opacity: 1, transform: "none" }],
      { duration: 190, easing: "ease-out" },
    );
    return;
  }
  const to = paper
    ? document.querySelector<HTMLElement>('[data-postal-board] .env[style*="letter"]')
    : document.querySelector<HTMLElement>("[data-postal-reading] article.letter");
  const target = to?.getBoundingClientRect();
  if (!origin || !target || !origin.width || !origin.height || !target.width || !target.height ||
    origin.bottom < 0 || origin.top > innerHeight || target.bottom < 0 || target.top > innerHeight) return;
  const echo = document.createElement("span");
  echo.className = "postal-motion-echo";
  echo.setAttribute("aria-hidden", "true");
  Object.assign(echo.style, {
    width: Math.min(origin.width, innerWidth) + "px", height: Math.min(origin.height, innerHeight) + "px",
    left: origin.left + "px", top: origin.top + "px",
  });
  document.body.append(echo);
  const clean = () => echo.remove();
  active = echo.animate([
    { opacity: .58, transform: "none" },
    { opacity: 0, transform: `translate(${target.left - origin.left}px,${target.top - origin.top}px)
      scale(${Math.min(3, target.width / origin.width)},${Math.min(3, target.height / origin.height)})` },
  ], { duration: 230, easing: "cubic-bezier(.15,.8,.27,1)" });
  active.finished.then(clean, clean);
}

export function postalFlight(rect: DOMRect) {
  if (!postalMotion() || document.documentElement.dataset.motion === "lite") return;
  document.querySelector(".postal-flight")?.remove();
  const mail = document.createElement("span");
  mail.className = "postal-flight";
  mail.setAttribute("aria-hidden", "true");
  mail.style.setProperty("--flight-x", Math.max(16, Math.min(innerWidth - 64, rect.left + rect.width * .5)) + "px");
  mail.style.setProperty("--flight-y", Math.max(20, Math.min(innerHeight - 48, rect.top + 12)) + "px");
  document.body.append(mail);
  mail.addEventListener("animationend", () => mail.remove(), { once: true });
  window.setTimeout(() => mail.remove(), 900);
}
