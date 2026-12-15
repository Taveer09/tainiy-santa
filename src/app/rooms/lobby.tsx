"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { isGroupInviteUrl } from "../../product/invites";
import { LOCALE_TAG } from "../../product/locale";
import { describeRequestError } from "../../product/request-copy";
import { ROOM_COPY } from "../../product/room-copy";
import { ProductLanguage, useProductLocale } from "../locale";
import { api, RequestError } from "../request";
import { Garland } from "../scene";
import { signalPostalCue } from "../postal-motion";
import { LOBBY_COPY } from "./lobby-copy";
import { roomCode } from "./lobby-input";
import "./lobby.css";

const lastRoomKey = "santa:last-room";
const recoveryPrefix = "santa:room-recovery:";
const timezones = ["Asia/Almaty", "Asia/Oral", "Europe/Moscow", "Europe/London", "UTC"];
type Step = 0 | 1 | 2;
type Invalid = {
  field: "title" | "name" | "code" | "exchangeDate" | "drawDate";
  message: "missingTitle" | "missingName" | "wrongCode" | "order" | "badDate";
};

export function RoomLobby({ initialCode, initialCreate, invalidInvite }: {
  initialCode: string; initialCreate: boolean; invalidInvite: boolean;
}) {
  const { locale } = useProductLocale();
  const t = ROOM_COPY[locale];
  const copy = LOBBY_COPY[locale];
  const [create, setCreate] = useState(initialCreate);
  const [step, setStep] = useState<Step>(0);
  const [host, setHost] = useState({
    title: "", name: "", budget: "", exchangeDate: "", drawDate: "", timezone: timezones[0], drawing: true,
  });
  const [guest, setGuest] = useState({ name: "", code: initialCode });
  const [recent, setRecent] = useState("");
  const [invalid, setInvalid] = useState<Invalid | null>(invalidInvite ? { field: "code", message: "wrongCode" } : null);
  const [failure, setFailure] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const sending = useRef(false);
  const focusStep = useRef(false);

  useEffect(() => {
    setReady(true);
    try {
      const id = localStorage.getItem(lastRoomKey);
      if (id && /^[\da-f-]{36}$/.test(id)) setRecent(id);
    } catch { /* storage is optional */ }
  }, []);

  // Moving focus to the heading announces the new step without opening a soft keyboard.
  useEffect(() => {
    if (focusStep.current) {
      focusStep.current = false;
      form.current?.querySelector<HTMLElement>("[data-step-focus]")?.focus();
    }
  }, [create, step]);

  function clearError() {
    setInvalid(null);
    setFailure(null);
  }

  function move(next: Step, creating = create) {
    if (busy || (step === next && creating === create)) return;
    clearError();
    focusStep.current = true;
    signalPostalCue("paper");
    setCreate(creating);
    setStep(next);
  }

  function reject(field: Invalid["field"], message: Invalid["message"]) {
    const input = form.current?.elements.namedItem(field);
    setInvalid({ field, message });
    if (input instanceof HTMLInputElement) {
      const details = input.closest("details");
      if (details) details.open = true;
      input.focus();
    }
  }

  function check(field: Invalid["field"], hint?: string) {
    return {
      "aria-invalid": invalid?.field === field || undefined,
      "aria-describedby": invalid?.field === field ? "lobby-error" : hint,
    };
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!ready || sending.current) return;
    clearError();
    if (create) {
      if (step === 0) {
        if (!host.title.trim()) return reject("title", "missingTitle");
        if (!host.name.trim()) return reject("name", "missingName");
        return move(1);
      }
      if (step === 1) {
        for (const field of ["exchangeDate", "drawDate"] as const) {
          const input = event.currentTarget.elements.namedItem(field);
          if (input instanceof HTMLInputElement && !input.validity.valid) return reject(field, "badDate");
        }
        if (host.drawDate && host.exchangeDate && host.drawDate > host.exchangeDate) return reject("drawDate", "order");
        return move(2);
      }
    } else {
      if (!roomCode(guest.code)) return reject("code", "wrongCode");
      if (!guest.name.trim()) return reject("name", "missingName");
    }

    sending.current = true;
    setBusy(true);
    try {
      const result = await api<{ room: string; recovery?: string }>(create ? "rooms/create" : "rooms/join", "POST",
        create ? host : { name: guest.name, code: roomCode(guest.code) });
      try {
        localStorage.setItem(lastRoomKey, result.room);
        if (result.recovery) sessionStorage.setItem(recoveryPrefix + result.room, result.recovery);
      } catch { /* the organizer can still issue a recovery link in settings */ }
      location.assign(`/rooms/${result.room}`);
    } catch (cause) {
      setFailure(cause);
      sending.current = false;
      setBusy(false);
    }
  }

  const next = !create ? t.enter : step === 2 ? t.create : step === 1 && !host.exchangeDate ? copy.skip : copy.next;
  const error = invalid ? copy[invalid.message] : !failure ? ""
    : !create && failure instanceof RequestError && failure.status === 404 ? t.noEntry : describeRequestError(failure, locale);
  const name = <label>{t.name}<input name="name" required maxLength={50} autoComplete="nickname"
    enterKeyHint={create ? "next" : "go"} {...check("name")}
    placeholder={create ? t.hostNamePlaceholder : t.guestNamePlaceholder}
    value={create ? host.name : guest.name}
    onChange={event => create ? setHost({ ...host, name: event.target.value }) : setGuest({ ...guest, name: event.target.value })} /></label>;

  return <main className="shell rooms-shell santa-lobby">
    <div className="row dispatch-bar"><a href="/">{t.home}</a><ProductLanguage /></div>
    <header className="dispatch-heading">
      <span className="dispatch-eyebrow"><i aria-hidden="true" />{copy.dispatch}</span>
      <h1>{t.title}</h1>
    </header>
    {recent && <p className="recent"><a href={`/rooms/${recent}`}>{t.recent}</a></p>}
    <div className="tabs room-tabs" role="group" aria-label={t.choose}>
      <button type="button" disabled={!ready || busy} aria-pressed={create} onClick={() => move(step, true)}><span aria-hidden="true">~/</span>{t.newTab}</button>
      <button type="button" disabled={!ready || busy} aria-pressed={!create} onClick={() => move(step, false)}><span aria-hidden="true">~/</span>{t.joinTab}</button>
    </div>
    <Garland />
    <div className="dispatch-layout">
    <form ref={form} data-postal-step={create ? step : "join"} className={`room-form composer ${create ? "santa-setup" : "santa-join"}`} method="post"
      noValidate onSubmit={submit} onChange={clearError} aria-busy={!ready || busy}>
      <fieldset disabled={!ready || busy}>
        <legend className="sr">{create ? t.newLegend : t.joinLegend}</legend>
        <div className="dispatch-ribbon" key={create ? step : "join"} aria-hidden="true"><span>{create ? copy.formTab : copy.joinTicket}</span><i /></div>
        {create && <ol className="santa-steps" aria-label={t.newLegend}>
          {copy.steps.map((label, i) => <li key={i} aria-current={step === i ? "step" : undefined} data-done={i < step || undefined}>
            <span aria-hidden="true">0{i + 1}</span><strong>{label}</strong>
          </li>)}
        </ol>}
        {create && step === 0 && <>
          <h2 tabIndex={-1} data-step-focus>{copy.group}</h2>
          <p className="hint">{copy.groupHint}</p>
          <div className="room-fields">
            <label>{t.roomTitle}<input name="title" autoComplete="off" required maxLength={70} placeholder={t.roomExample}
              enterKeyHint="next" {...check("title")} value={host.title} onChange={event => setHost({ ...host, title: event.target.value })}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && !host.name && host.title.trim()) {
                  event.preventDefault();
                  form.current?.querySelector<HTMLInputElement>("[name=name]")?.focus();
                }
              }} /></label>
            {name}
          </div>
        </>}
        {create && step === 1 && <>
          <h2 tabIndex={-1} data-step-focus>{copy.schedule}</h2>
          <p className="hint">{copy.optional}</p>
          <div className="room-fields">
            <label>{t.budget}<input name="budget" maxLength={80} placeholder={t.budgetExample}
              value={host.budget} onChange={event => setHost({ ...host, budget: event.target.value })} /></label>
            <label>{t.exchangeDate}<input name="exchangeDate" type="date" max="9999-12-31" {...check("exchangeDate", "lobby-reveal")}
              value={host.exchangeDate} onChange={event => setHost({ ...host, exchangeDate: event.target.value })} /></label>
          </div>
          <p id="lobby-reveal" className="hint">{copy.reveal}</p>
          <details className="room-management">
            <summary>{copy.calendar}</summary>
            <div className="room-fields">
              <label>{t.drawDate}<input name="drawDate" type="date" max="9999-12-31" {...check("drawDate")}
                value={host.drawDate} onChange={event => setHost({ ...host, drawDate: event.target.value })} /></label>
              <label>{t.timezone}<select name="timezone" value={host.timezone} onChange={event => setHost({ ...host, timezone: event.target.value })}>
                {timezones.map(zone => <option key={zone} value={zone}>{zone}</option>)}
              </select></label>
            </div>
            <p className="hint">{t.datesHint}</p>
          </details>
        </>}
        {create && step === 2 && <>
          <h2 tabIndex={-1} data-step-focus>{host.title.trim()}</h2>
          <p className="hint">{[
            `${t.hostLabel}: ${host.name.trim()}`, host.budget.trim(),
            host.exchangeDate && new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: "medium", timeZone: "UTC" }).format(new Date(host.exchangeDate)),
          ].filter(Boolean).join(" · ")}</p>
          <fieldset className="choice">
            <legend>{t.draw}</legend>
            <label><input type="radio" name="drawing" value="online" checked={host.drawing} onChange={() => setHost({ ...host, drawing: true })} />
              <span><strong>{t.online} <small>· {copy.recommended}</small></strong>{t.onlineHint}</span></label>
            <label><input type="radio" name="drawing" value="offline" checked={!host.drawing} onChange={() => setHost({ ...host, drawing: false })} />
              <span><strong>{t.offline}</strong>{copy.offline}</span></label>
          </fieldset>
          {host.drawing && !host.exchangeDate && <p role="status" data-kind="info" className="hint santa-missing-date">{copy.noReveal}</p>}
        </>}
        {!create && <>
          <h2 tabIndex={-1} data-step-focus>{t.joinLegend}</h2>
          <p id="lobby-code" className="hint">{roomCode(guest.code) ? copy.ready : copy.paste}</p>
          <div className="room-fields">
            <label>{t.code}<input className="code" name="code" autoCapitalize="characters" autoComplete="off" spellCheck={false}
              maxLength={10} placeholder="K7M4X" required enterKeyHint="next" {...check("code", "lobby-code")}
              value={guest.code} onChange={event => setGuest({ ...guest, code: event.target.value })}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.nativeEvent.isComposing && !guest.name && roomCode(guest.code)) {
                  event.preventDefault();
                  form.current?.querySelector<HTMLInputElement>("[name=name]")?.focus();
                }
              }}
              onPaste={event => {
                event.preventDefault();
                // Only a canonical public group link is an invitation. Never paste a personal token into this field.
                const text = event.clipboardData.getData("text").trim();
                const code = roomCode(isGroupInviteUrl(text, location.origin) ? new URL(text).searchParams.get("code") ?? "" : text);
                if (!code) {
                  setGuest({ ...guest, code: "" });
                  return reject("code", "wrongCode");
                }
                clearError();
                setGuest({ ...guest, code });
                form.current?.querySelector<HTMLInputElement>("[name=name]")?.focus();
              }} /></label>
            {name}
          </div>
        </>}
        {error && <p id="lobby-error" className="error" role="alert">{error}</p>}
        <div className="santa-navigation">
          {create && step > 0 && <button type="button" className="quiet santa-back" onClick={() => move(step === 2 ? 1 : 0)}>{copy.back}</button>}
          <button type="submit" className="primary" disabled={!ready}>{busy ? create ? copy.creating : copy.joining : next}</button>
        </div>
      </fieldset>
    </form>
    <aside className="dispatch-ticket">
      <span className="dispatch-perf" aria-hidden="true" />
      <div className="dispatch-ticket-label"><span>{create ? copy.album : copy.desk}</span>
        <svg viewBox="0 0 48 40" width="48" height="40" fill="none" aria-hidden="true"><rect x="6" y="7" width="35" height="25" rx="1" stroke="currentColor" strokeWidth="2"/><path d="M7 9l16.5 13L40 9M7 31l11-12m22 12L29 19M2 35h44M1 3h46" stroke="currentColor" strokeWidth="2"/></svg>
      </div>
      {create
        ? <ol className="dispatch-route">
            {copy.steps.map((label, i) => <li key={label} aria-current={step === i ? "step" : undefined} data-done={step > i || undefined}>
              <span aria-hidden="true">{step > i ? "✓" : `0${i + 1}`}</span>
              <div><strong>{label}</strong><p>{copy.routes[i]}</p></div>
            </li>)}
          </ol>
        : <><h2>{copy.joinTicket}</h2><p>{copy.joinRules}</p><div className="dispatch-code" aria-hidden="true"><i/><i/><i/><i/><i/></div></>}
      <div className="dispatch-barcode" aria-hidden="true" />
    </aside>
    </div>
    <div className="room-actions dispatch-footer"><a href="/demo" className="room-link">{t.demo}</a></div>
  </main>;
}
