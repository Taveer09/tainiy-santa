"use client";

import { useEffect, useRef, useState } from "react";
import { api, RequestError } from "../request";
import { Entrance } from "../scene";

export default function Join() {
  const token = useRef("");
  const started = useRef(false);
  const [status, setStatus] = useState<"opening" | "missing" | "invalid" | "retry">("opening");

  async function open(invitation: string) {
    setStatus("opening");
    try {
      if (invitation) await api("session", "POST", { token: invitation });
      else await api("class");
      location.replace("/");
    } catch (cause) {
      if (cause instanceof RequestError && cause.status === 401) {
        setStatus(invitation ? "invalid" : "missing");
      } else {
        setStatus("retry");
      }
    }
  }

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    token.current = new URLSearchParams(location.hash.slice(1)).get("token") ?? "";
    if (location.hash) history.replaceState(null, "", location.pathname);
    void open(token.current);
  }, []);

  return <Entrance state={
    status === "opening" ? ["wait", "открываем почту"] :
    status === "missing" ? ["wait", "ждём приглашение"] : ["err", "вход не удался"]
  }>
    {status === "opening" && <p role="status">Открываем почту…</p>}
    {status === "missing" && <p>Открой личную ссылку от организатора.</p>}
    {status === "invalid" && <p role="alert">Эта ссылка устарела или уже использована. Открой сайт в браузере, где ты уже входил, или попроси организатора выдать новую ссылку.</p>}
    {status === "retry" && <>
      <p className="error" role="alert">Не удалось открыть почту. Попробуй ещё раз.</p>
      <button className="primary" onClick={() => void open(token.current)}>Повторить</button>
    </>}
  </Entrance>;
}
