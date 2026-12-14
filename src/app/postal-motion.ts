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

let active: ViewTransition | undefined;
let generation = 0;
export function postalTransition(update: () => void, kind: "letter" | "counter") {
  const current = ++generation;
  active?.skipTransition();
  const root = document.documentElement;
  delete root.dataset.postalTransition;
  active = undefined;
  if (!postalMotion() || document.documentElement.dataset.motion === "lite" || !document.startViewTransition) {
    update();
    return;
  }
  root.dataset.postalTransition = kind;
  const transition = active = document.startViewTransition(() => {
    if (generation === current) flushSync(update);
  });
  transition.ready.catch(() => undefined);
  transition.finished.catch(() => undefined).finally(() => {
    if (generation === current) {
      delete root.dataset.postalTransition;
      active = undefined;
    }
  });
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
