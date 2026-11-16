"use client";

import { useEffect, useRef, useState } from "react";
import { api } from "../request";
import { Entrance } from "../scene";

export default function Join() {
  const [token, setToken] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const read = useRef(false);
  useEffect(() => {
    if (read.current) return;
    read.current = true;
    setToken(new URLSearchParams(location.hash.slice(1)).get("token") ?? "");
    history.replaceState(null, "", location.pathname);
  }, []);
  return <Entrance state={error ? ["err", "вход не удался"] : token ? ["ok", "приглашение найдено"] : ["wait", "ждём приглашение"]}>
    <p>{token ? "Если ссылка открылась в мессенджере, лучше сначала открыть её в Safari или Chrome." :
      "Открой личное приглашение, которое тебе отправил организатор. Если ссылка уже использована, попроси новую."}</p>
    {token && <div className="actions">
      <button className="primary" disabled={busy} onClick={async () => {
        setBusy(true);
        setError("");
        try {
          await api("session", "POST", { token });
          location.replace("/");
        } catch (cause) {
          setError((cause as Error).message);
          setBusy(false);
        }
      }}>{busy ? "Входим…" : "Войти в почту"}</button>
      <button className="quiet" onClick={async () => {
        try {
          await navigator.clipboard.writeText(new URL("/join#token=" + encodeURIComponent(token), location.origin).href);
          setCopied(true);
        } catch {
          setError("Открой исходную ссылку из сообщения в Safari или Chrome.");
        }
      }}>{copied ? "Ссылка скопирована" : "Скопировать приглашение"}</button>
    </div>}
    {error && <p className="error" role="alert">{error}</p>}
    <a href="/">У меня уже есть доступ</a>
  </Entrance>;
}
