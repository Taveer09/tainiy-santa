"use client";

import { useProductLocale } from "./locale";
import { SHELL_COPY } from "../product/shell-copy";

import { useEffect, useState } from "react";
import type { api } from "./request";

function decodeKey(value: string) {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return Uint8Array.from(atob(base64), char => char.charCodeAt(0));
}

function onAppleMobile() {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

function isInstalled() {
  return matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function InstalledInvitation() {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
  const [installed, setInstalled] = useState(false);
  const [invalid, setInvalid] = useState(false);
  useEffect(() => setInstalled(isInstalled()), []);
  if (!installed) return null;
  return <form onSubmit={event => {
    event.preventDefault();
    const value = new FormData(event.currentTarget).get("invitation");
    try {
      const url = new URL(String(value).trim());
      const token = new URLSearchParams(url.hash.slice(1)).get("token") ?? "";
      if (url.origin === location.origin && /^(?:\/join|\/rooms\/[\da-f-]{36})\/?$/.test(url.pathname) && /^[\w-]{43}$/.test(token)) {
        location.assign(url.pathname + url.hash);
        return;
      }
    } catch { /* Show the same hint for a missing or incomplete link. */ }
    setInvalid(true);
  }}>
    <label>{copy.privateLink}<input name="invitation" type="url" autoComplete="off" required /></label>
    <button type="submit">{copy.signIn}</button>
    {invalid && <p role="alert">{copy.copyFull}</p>}
  </form>;
}

export function PushSettings({ request }: { request: typeof api }) {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
  const [setup, setSetup] = useState<{
    registration: ServiceWorkerRegistration;
    key: Uint8Array<ArrayBuffer>;
    subscription: PushSubscription | null;
    enabled: boolean;
  } | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    let active = true;
    async function prepare() {
      if (onAppleMobile() && !isInstalled()) {
        if (active) setMessage(copy.iphone);
        return;
      }
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setMessage(copy.noPush);
        return;
      }
      if (Notification.permission === "denied") {
        if (active) setMessage(copy.deniedPush);
        return;
      }
      try {
        const { publicKey } = await request<{ publicKey: string | null }>("push");
        if (!publicKey) {
          if (active) setMessage(copy.unavailablePush);
          return;
        }
        await navigator.serviceWorker.register("/sw.js");
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        const status = subscription
          ? await request<{ enabled: boolean }>("push", "POST", { type: "status", endpoint: subscription.endpoint })
          : { enabled: false };
        if (active) setSetup({ registration, key: decodeKey(publicKey), subscription, enabled: status.enabled });
      } catch {
        if (active) setMessage(copy.checkPush);
      }
    }
    void prepare();
    return () => { active = false; };
  }, [request, copy]);

  async function toggle() {
    if (!setup || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (setup.enabled && setup.subscription) {
        await request("push", "POST", { type: "disable", endpoint: setup.subscription.endpoint });
        setSetup({ ...setup, enabled: false });
      } else {
        const subscription = setup.subscription ?? await setup.registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: setup.key,
        });
        const data = subscription.toJSON();
        await request("push", "POST", { type: "enable", endpoint: subscription.endpoint, keys: data.keys });
        setSetup({ ...setup, subscription, enabled: true });
      }
    } catch {
      if (Notification.permission === "denied") {
        setBlocked(true);
        setMessage(copy.deniedPush);
      } else {
        setMessage(copy.changePush);
      }
    } finally { setBusy(false); }
  }

  return <div className="row push-settings">
    {setup && <button className={setup.enabled ? "push-toggle" : "push-toggle primary"} type="button" disabled={busy || blocked} onClick={toggle}>
      <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
      </svg>
      {setup.enabled ? copy.disablePush : copy.enablePush}
    </button>}
    {message && <p role="status">{message}</p>}
  </div>;
}
