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
    void open(token.current);
  }, []);

  return <Entrance log={[
    status === "opening" ? ["wait", "открываем почту"] :
    status === "missing" ? ["wait", "ждём приглашение"] : ["err", "вход не удался"],
  ]}>
    {status === "opening" && <p role="status">Открываем почту…</p>}
    {status === "missing" && <>
      <p>Открой личную ссылку от организатора.</p>
      <p className="hint">Нет ссылки, но есть код комнаты? <a href="/rooms">Войти по коду</a></p>
    </>}
    {status === "invalid" && <p role="alert">Эта ссылка недействительна. Проверь, что скопировал её целиком, или попроси организатора выдать новую.</p>}
    {status === "retry" && <>
      <p className="error" role="alert">Не удалось открыть почту. Попробуй ещё раз.</p>
      <button className="primary" onClick={() => void open(token.current)}>Повторить</button>
    </>}
  </Entrance>;
}
