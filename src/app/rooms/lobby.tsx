"use client";

import { useEffect, useState } from "react";
import { api } from "../request";
import { Garland } from "../scene";

const lastRoomKey = "santa:last-room";
const recoveryPrefix = "santa:room-recovery:";

export function RoomLobby({ initialCode, initialCreate }: { initialCode: string; initialCreate: boolean }) {
  const [create, setCreate] = useState(initialCreate);
  const [recent, setRecent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(true);
    try {
      const id = localStorage.getItem(lastRoomKey);
      if (id && /^[\da-f-]{36}$/.test(id)) setRecent(id);
    } catch { /* storage is optional */ }
  }, []);

  return <main className="shell rooms-shell">
    <a href="/">← Главная · класс 9H</a>
    <Garland />
    <h1>Тайный Санта для своей группы</h1>
    <div className="room-links" aria-label="Действия с комнатой">
      <button type="button" aria-pressed={create} onClick={() => { setCreate(true); setError(""); }}>Создать комнату</button>
      <button type="button" aria-pressed={!create} onClick={() => { setCreate(false); setError(""); }}>Войти по коду</button>
      {recent && <a href={`/rooms/${recent}`}>Вернуться в последнюю комнату</a>}
    </div>
    <form className="room-form composer" onSubmit={async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      setError("");
      try {
        const name = form.get("name");
        const data = create ? {
          name, title: form.get("title"), exchangeDate: form.get("exchangeDate"),
          budget: form.get("budget"), drawing: form.get("drawing") === "online",
        } : { name, code: form.get("code") };
        const result = await api<{ room: string; recovery?: string }>(`rooms/${create ? "create" : "join"}`, "POST", data);
        try {
          localStorage.setItem(lastRoomKey, result.room);
          if (result.recovery) sessionStorage.setItem(recoveryPrefix + result.room, result.recovery);
        } catch { /* the organizer can still issue a recovery link in settings */ }
        location.assign(`/rooms/${result.room}`);
      } catch (cause) {
        setError((cause as Error).message);
        setBusy(false);
      }
    }}>
      <fieldset disabled={busy} key={String(create)}>
        <legend>{create ? "Новая комната" : "Заявка на вход"}</legend>
        {create ? <>
          <label>Название комнаты<input name="title" autoComplete="off" required maxLength={70} /></label>
          <div className="room-fields">
            <label>Дата обмена<input name="exchangeDate" type="date" /></label>
            <label>Бюджет<input name="budget" placeholder="Например, 5 000 ₸" maxLength={80} /></label>
          </div>
          <label>Жеребьёвка<select name="drawing" defaultValue="offline">
            <option value="offline">Уже провели или проведём вживую</option>
            <option value="online">Проведём на сайте</option>
          </select></label>
        </> : <label>Код комнаты<input name="code" autoCapitalize="characters" autoComplete="off" defaultValue={initialCode} minLength={10} maxLength={10} required /></label>}
        <label>Твоё имя<input name="name" required maxLength={50} autoComplete="nickname" /></label>
        {!create && <p className="hint">Организатор подтвердит заявку и откроет доступ к комнате.</p>}
        <button className="primary" disabled={!ready}>{create ? "Создать" : "Отправить заявку"}</button>
      </fieldset>
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  </main>;
}
