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
    <a href="/">← Главная</a>
    <h1>Тайный Санта для своей группы</h1>
    {recent && <p className="recent"><a href={`/rooms/${recent}`}>Вернуться в последнюю комнату →</a></p>}
    {/* The same tabs and garland as inside a room, so the lobby already feels like the place it leads to. */}
    <div className="tabs room-tabs" role="group" aria-label="Что сделать">
      <button type="button" aria-pressed={create} onClick={() => { setCreate(true); setError(""); }}><span aria-hidden="true">~/</span>новая комната</button>
      <button type="button" aria-pressed={!create} onClick={() => { setCreate(false); setError(""); }}><span aria-hidden="true">~/</span>вход по коду</button>
    </div>
    <Garland />
    <form className="room-form composer" onSubmit={async event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      setBusy(true);
      setError("");
      try {
        const name = form.get("name");
        const data = create ? {
          name, title: form.get("title"), exchangeDate: form.get("exchangeDate"),
          drawDate: form.get("drawDate"), timezone: form.get("timezone"),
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
        <legend className="sr">{create ? "Новая комната" : "Вход по коду"}</legend>
        {create ? <>
          <label>Название комнаты<input name="title" autoComplete="off" required maxLength={70} placeholder="Например, Отдел дизайна" /></label>
          <div className="room-fields">
            <label>Дата обмена<input name="exchangeDate" type="date" /></label>
            <label>Бюджет<input name="budget" placeholder="Например, 5 000 ₸" maxLength={80} /></label>
          </div>
          <details className="room-management">
            <summary>Даты для календаря</summary>
            <div className="room-fields">
              <label>Дата жеребьёвки<input name="drawDate" type="date" /></label>
              <label>Часовой пояс комнаты<select name="timezone" defaultValue="Asia/Almaty">
                <option value="Asia/Almaty">Қазақстан · Asia/Almaty</option>
                <option value="Asia/Oral">Орал · Asia/Oral</option>
                <option value="Europe/Moscow">Москва · Europe/Moscow</option>
                <option value="Europe/London">London · Europe/London</option>
                <option value="UTC">UTC</option>
              </select></label>
            </div>
            <p className="hint">Даты можно скачать для календаря. Жеребьёвка не запустится автоматически.</p>
          </details>
          <fieldset className="choice">
            <legend>Жеребьёвка</legend>
            <label><input type="radio" name="drawing" value="offline" defaultChecked />
              <span><strong>Вживую или уже провели</strong>Сайт нужен для вишлистов и анонимных вопросов.</span></label>
            <label><input type="radio" name="drawing" value="online" />
              <span><strong>На сайте</strong>Когда все соберутся, ты нажмёшь одну кнопку — и каждый увидит, кому дарит.</span></label>
          </fieldset>
        </> : <>
          <label>Код комнаты<input className="code" name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={initialCode}
            minLength={5} maxLength={10} pattern="(?:[2-9A-HJ-NP-Za-hj-np-z]{5}|[A-Fa-f0-9]{10})" title="Введи новый код из 5 знаков или старый из 10" placeholder="K7M4X" required /></label>
          <p className="hint">Код даёт организатор. Если открыл ссылку для группы, он уже вписан.</p>
        </>}
        <label>Твоё имя<input name="name" required maxLength={50} autoComplete="nickname" placeholder={create ? "Так тебя увидит группа" : "Как тебя знает группа"} /></label>
        <button className="primary" disabled={!ready}>{create ? "Создать комнату" : "Войти в комнату"}</button>
      </fieldset>
      {error && <p role="alert" className="error">{error}</p>}
    </form>
  </main>;
}
