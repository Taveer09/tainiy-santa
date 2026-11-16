"use client";

import { useEffect, useRef, useState } from "react";
import { Board } from "../../board";
import { api } from "../../request";

export function RoomEntry({ id }: { id: string }) {
  const [ready, setReady] = useState(false);
  const [error, setError] = useState("");
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = new URLSearchParams(location.hash.slice(1)).get("token");
    if (!token) { setReady(true); return; }
    history.replaceState(null, "", location.pathname);
    api(`rooms/${id}/recover`, "POST", { token })
      .then(() => {
        try { localStorage.setItem("santa:last-room", id); } catch { /* storage is optional */ }
        setReady(true);
      })
      .catch(cause => setError((cause as Error).message));
  }, [id]);

  if (ready) return <Board roomId={id} />;
  return <main className="shell rooms-shell">
    <a href="/rooms">← Комнаты</a>
    <h1>Тайный Санта</h1>
    {error ? <p className="error" role="alert">{error}</p> : <p role="status">Открываем комнату…</p>}
    {error && <a href={`/rooms/${id}`}>Открыть с сохранённым входом</a>}
  </main>;
}
