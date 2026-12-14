"use client";

import { describeRequestError } from "../../product/request-copy";

import { useEffect, useState } from "react";
import { api } from "../request";
import { Garland } from "../scene";
import { ProductLanguage, useProductLocale } from "../locale";
import { ROOM_COPY, roomProblem } from "../../product/room-copy";

const lastRoomKey = "santa:last-room";
const recoveryPrefix = "santa:room-recovery:";

export function RoomLobby({ initialCode, initialCreate }: { initialCode: string; initialCreate: boolean }) {
  const { locale } = useProductLocale();
  const t = ROOM_COPY[locale];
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
    <a href="/">{t.home}</a>
    <h1>{t.title}</h1>
    {recent && <p className="recent"><a href={`/rooms/${recent}`}>{t.recent}</a></p>}
    {/* The same tabs and garland as inside a room, so the lobby already feels like the place it leads to. */}
    <div className="tabs room-tabs" role="group" aria-label={t.choose}>
      <button type="button" aria-pressed={create} onClick={() => { setCreate(true); setError(""); }}><span aria-hidden="true">~/</span>{t.newTab}</button>
      <button type="button" aria-pressed={!create} onClick={() => { setCreate(false); setError(""); }}><span aria-hidden="true">~/</span>{t.joinTab}</button>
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
        setError(describeRequestError(cause, locale));
        setBusy(false);
      }
    }}>
      <fieldset disabled={busy} key={String(create)}>
        <legend className="sr">{create ? t.newLegend : t.joinLegend}</legend>
        {create ? <>
          <label>{t.roomTitle}<input name="title" autoComplete="off" required maxLength={70} placeholder={t.roomExample} /></label>
          <div className="room-fields">
            <label>{t.exchangeDate}<input name="exchangeDate" type="date" /></label>
            <label>{t.budget}<input name="budget" placeholder={t.budgetExample} maxLength={80} /></label>
          </div>
          <details className="room-management">
            <summary>{t.dates}</summary>
            <div className="room-fields">
              <label>{t.drawDate}<input name="drawDate" type="date" /></label>
              <label>{t.timezone}<select name="timezone" defaultValue="Asia/Almaty">
                <option value="Asia/Almaty">Asia/Almaty</option>
                <option value="Asia/Oral">Asia/Oral</option>
                <option value="Europe/Moscow">Europe/Moscow</option>
                <option value="Europe/London">Europe/London</option>
                <option value="UTC">UTC</option>
              </select></label>
            </div>
            <p className="hint">{t.datesHint}</p>
          </details>
          <fieldset className="choice">
            <legend>{t.draw}</legend>
            <label><input type="radio" name="drawing" value="offline" defaultChecked />
              <span><strong>{t.offline}</strong>{t.offlineHint}</span></label>
            <label><input type="radio" name="drawing" value="online" />
              <span><strong>{t.online}</strong>{t.onlineHint}</span></label>
          </fieldset>
        </> : <>
          <label>{t.code}<input className="code" name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false} defaultValue={initialCode}
            minLength={5} maxLength={10} pattern="(?:[2-9A-HJ-NP-Za-hj-np-z]{5}|[A-Fa-f0-9]{10})" title={t.codePattern} placeholder="K7M4X" required /></label>
          <p className="hint">{t.codeHint}</p>
        </>}
        <label>{t.name}<input name="name" required maxLength={50} autoComplete="nickname" placeholder={create ? t.hostNamePlaceholder : t.guestNamePlaceholder} /></label>
        <button className="primary" disabled={!ready}>{create ? t.create : t.enter}</button>
      </fieldset>
      {error && <p role="alert" className="error">{roomProblem(locale, error)}</p>}
    </form>
    <div className="room-actions"><a href="/demo" className="room-link">{t.demo}</a><ProductLanguage /></div>
  </main>;
}
