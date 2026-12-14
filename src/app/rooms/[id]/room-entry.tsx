"use client";

import { useEffect, useRef, useState } from "react";
import { Board } from "../../board";
import { api, RequestError } from "../../request";
import { useProductLocale } from "../../locale";
import { boardCopy } from "../../../product/board-copy";

const leaveFirst = {
  ru: "В этой комнате уже открыт другой профиль. Сначала выйди из него.",
  kk: "Бұл бөлмеде басқа профиль ашық. Алдымен одан шық.",
  en: "Another profile is signed in to this room. Sign out first.",
};
const useSaved = { ru: "Открыть с сохранённым входом", kk: "Сақталған профильді ашу", en: "Open with the current sign-in" };

export function RoomEntry({ id }: { id: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);
  const { locale } = useProductLocale();
  const copy = boardCopy(locale);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(location.hash.slice(1)).get("token");
    if (!token) { setReady(true); return; }
    history.replaceState(null, "", location.pathname);
    try { sessionStorage.removeItem("santa:room-recovery:" + id); } catch { /* saved link was cleared when possible */ }
    api(`rooms/${id}/recover`, "POST", { token })
      .then(() => {
        try { localStorage.setItem("santa:last-room", id); } catch { /* storage is optional */ }
        setReady(true);
      })
      .catch(cause => setError(cause instanceof RequestError && cause.status === 409 ? "another_profile" : (cause as Error).message));
  }, [id]);

  if (ready) return <Board roomId={id} />;
  return <main className="shell rooms-shell">
    <a href="/rooms">{copy.rooms}</a>
    <h1>{copy.brand}</h1>
    {error ? <p className="error" role="alert">{error === "another_profile" ? leaveFirst[locale] : error}</p> : <p role="status">{copy.openingRoom}</p>}
    {error && <a href={`/rooms/${id}`}>{useSaved[locale]}</a>}
  </main>;
}
