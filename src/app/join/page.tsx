"use client";

import { ProductLanguage, useProductLocale } from "../locale";
import { SHELL_COPY } from "../../product/shell-copy";

import { useEffect, useRef, useState } from "react";
import { api, RequestError } from "../request";
import { Entrance } from "../scene";

export default function Join() {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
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
    status === "opening" ? ["wait", copy.openingLog] :
    status === "missing" ? ["wait", copy.waitingLog] : ["err", copy.failureLog],
  ]}>
    {status === "opening" && <p role="status">{copy.openingMail}</p>}
    {status === "missing" && <>
      <p>{copy.invite}</p>
      <p className="hint">{copy.haveCode} <a href="/rooms">{copy.joinCode}</a></p>
    </>}
    {status === "invalid" && <p role="alert">{copy.invalidLink}</p>}
    {status === "retry" && <>
      <p className="error" role="alert">{copy.mailFailure}</p>
      <button className="primary" onClick={() => void open(token.current)}>{copy.retry}</button>
    </>}
    {status !== "opening" && <ProductLanguage />}
  </Entrance>;
}
