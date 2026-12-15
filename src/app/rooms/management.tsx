"use client";

import { describeRequestError } from "../../product/request-copy";

import { useCallback, useEffect, useRef, useState } from "react";
import type { RoomMember, RoomSummary } from "../../contracts";
import { api } from "../request";
import { groupInviteUrl } from "../../product/invites";
import { RoomInviteQr } from "./invite-qr";
import { useProductLocale } from "../locale";
import { ROOM_COPY, roomProblem, roomText } from "../../product/room-copy";

type Manager = {
  code: string;
  joining: boolean;
  drawn: boolean;
  drawing: boolean;
  members: RoomMember[];
};
type Command =
  | { type: "approval"; member: string; approve: boolean }
  | { type: "joining"; open: boolean }
  | { type: "recovery"; member: string }
  | { type: "draw" }
  | { type: "close" };
type Copied = "group" | "own" | "member" | "";

const pollEvery = 5_000;
const select = (event: React.FocusEvent<HTMLInputElement>) => event.currentTarget.select();

/* The organizer's side of a room: inviting comes first, the rest of the controls fold away below. */
export function RoomManagement({ room, refresh, onChange, onMembers, onClose }: {
  room: RoomSummary;
  refresh: number;
  onChange: () => void;
  onMembers: () => void;
  onClose: () => void;
}) {
  const { locale } = useProductLocale();
  const t = ROOM_COPY[locale];
  const path = `rooms/${room.id}/manage`;
  const [manager, setManager] = useState<Manager | null>(null);
  const [ownLink, setOwnLink] = useState("");
  const [memberLink, setMemberLink] = useState<{ name: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<Copied>("");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<"" | "draw" | "close">("");
  const [baseUrl, setBaseUrl] = useState("");
  const [canShare, setCanShare] = useState(false);
  const codeDialog = useRef<HTMLDialogElement>(null);
  const prompted = useRef(false);
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState("");
  const keepCodeKey = "santa:keep-room-code:" + room.id;
  const known = useRef<number | null>(null);
  const requestId = useRef(0);
  const inFlight = useRef<Promise<void> | null>(null);

  useEffect(() => {
    setBaseUrl(location.origin);
    setCanShare(typeof navigator.share === "function");
    try {
      const token = sessionStorage.getItem("santa:room-recovery:" + room.id);
      if (token) setOwnLink(`${location.origin}/rooms/${room.id}#token=${token}`);
    } catch { /* storage is optional */ }
  }, [room.id]);

  const legacyCode = manager?.code.length === 10 ? manager.code : "";
  useEffect(() => {
    if (!legacyCode || prompted.current) return;
    prompted.current = true;
    try { if (localStorage.getItem(keepCodeKey) === legacyCode) return; } catch { /* storage is optional */ }
    codeDialog.current?.showModal();
  }, [legacyCode, keepCodeKey]);

  async function shortenCode() {
    setCodeError("");
    setCodeBusy(true);
    try {
      const { code } = await api<{ code: string }>(path, "POST", { type: "shorten-code" });
      setManager(current => current && { ...current, code });
      setCopied("");
      codeDialog.current?.close();
    } catch (cause) {
      setCodeError(describeRequestError(cause, locale));
    } finally {
      setCodeBusy(false);
    }
  }

  const reload = useCallback((force = false): Promise<void> => {
    if (!force && inFlight.current) return inFlight.current;
    const id = ++requestId.current;
    const pending = api<Manager>(path).then(next => {
      // A poll begun before a command must not replace the confirmed new state.
      if (id !== requestId.current) return;
      setManager(next);
      const count = next.members.filter(person => person.status === "approved").length;
      if (known.current !== null && known.current !== count) onMembers();
      known.current = count;
    }).finally(() => {
      if (id === requestId.current) inFlight.current = null;
    });
    inFlight.current = pending;
    return pending;
  }, [path, onMembers]);

  /* Before the draw, members can arrive at any time. Poll only while visible,
     coalesce simultaneous focus/timer/manual reads, and honor an explicit refresh. */
  const drawn = manager?.drawn ?? room.drawn;
  useEffect(() => {
    let stopped = false;
    const quiet = () => {
      if (!stopped && document.visibilityState === "visible") void reload().catch(() => undefined);
    };
    void reload().catch(cause => { if (!stopped) setError(describeRequestError(cause, locale)); });
    if (drawn) return () => { stopped = true; };
    const timer = window.setInterval(quiet, pollEvery);
    document.addEventListener("visibilitychange", quiet);
    window.addEventListener("focus", quiet);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", quiet);
      window.removeEventListener("focus", quiet);
    };
  }, [reload, drawn, locale, refresh]);

  async function run(command: Command) {
    setError("");
    setCopied("");
    setBusy(true);
    try {
      const { token } = await api<{ token?: string }>(path, "POST", command);
      if (command.type === "close") {
        onClose();
        return;
      }
      setConfirm("");
      if (command.type === "recovery" && token) {
        const member = manager?.members.find(person => person.id === command.member);
        setMemberLink({ name: member?.name ?? t.memberLabel, url: `${baseUrl}/rooms/${room.id}#token=${token}` });
      } else {
        onChange();
        await reload(true);
      }
    } catch (cause) { setError(describeRequestError(cause, locale)); }
    finally { setBusy(false); }
  }

  async function copy(value: string, what: Copied) {
    setError("");
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      setError(ROOM_COPY.ru.cannotCopy);
    }
  }

  const sharedLink = manager ? groupInviteUrl(baseUrl, manager.code) : "";
  const pending = manager?.members.filter(person => person.status === "pending") ?? [];
  const approved = manager?.members.filter(person => person.status === "approved") ?? [];
  const drawBlocker = pending.length ? roomText(t.requestCount, { count: pending.length }) :
    approved.length < 2 ? t.drawMinimum : "";

  return <>
    <dialog ref={codeDialog} className="room-code-dialog composer" aria-labelledby="room-code-title"
      onCancel={event => { if (codeBusy) event.preventDefault(); }}>
      <div className="room-code-heading">
        <h2 id="room-code-title">{t.code}</h2>
        <button type="button" className="quiet" aria-label={t.close} disabled={codeBusy}
          onClick={() => codeDialog.current?.close()}>×</button>
      </div>
      <p>{t.shortCodeIntro}</p>
      <p className="hint">{t.shortCodeHint}</p>
      {codeError && <p role="alert" className="error">{roomProblem(locale, codeError)}</p>}
      <div className="room-actions">
        <button type="button" className="primary" disabled={codeBusy} onClick={shortenCode}>
          {codeBusy ? t.shortening : t.shorten}
        </button>
        <button type="button" disabled={codeBusy} onClick={() => {
          try { localStorage.setItem(keepCodeKey, legacyCode); } catch { /* storage is optional */ }
          codeDialog.current?.close();
        }}>{t.retain}</button>
      </div>
    </dialog>
    {error && <p className="error" role="alert">{roomProblem(locale, error)}</p>}

    {manager && !manager.drawn && <section className="invite composer" aria-labelledby="invite-title">
      <h2 id="invite-title">{t.inviteHeading}</h2>
      <p>{manager.joining
        ? t.inviteJoin
        : t.inviteClosed}</p>
      <div className="room-fields">
        <label>{t.code}<input className="code" readOnly value={manager.code} onFocus={select} /></label>
        <label>{t.groupLink}<input readOnly value={sharedLink} onFocus={select} /></label>
      </div>
      <div className="room-actions">
        {canShare && sharedLink && <button type="button" className="primary" onClick={() => {
          navigator.share({ title: room.title, text: roomText(t.shareIntro, { title: room.title }), url: sharedLink }).catch(() => undefined);
        }}>{t.share}</button>}
        <button type="button" disabled={!sharedLink} className={canShare ? undefined : "primary"} onClick={() => copy(sharedLink, "group")}>{t.copyLink}</button>
        <RoomInviteQr key={sharedLink} invite={sharedLink} origin={baseUrl} />
        <span className="tally">{roomText(t.roomSize, { count: approved.length })}</span>
      </div>
      {copied === "group" && <p role="status" data-kind="ok">{t.copied}</p>}

      {manager.drawing && (confirm === "draw" ? <div className="confirm">
        <p>{roomText(t.drawConfirm, { count: approved.length })}</p>
        <div className="room-actions">
          <button type="button" className="primary" disabled={busy} onClick={() => run({ type: "draw" })}>{t.drawYes}</button>
          <button type="button" disabled={busy} onClick={() => setConfirm("")}>{t.drawWait}</button>
        </div>
      </div> : <div className="room-actions draw">
        <button type="button" className="primary" disabled={busy || Boolean(drawBlocker)} aria-describedby="draw-hint"
          onClick={() => setConfirm("draw")}>{t.drawNow}</button>
        <p className="hint" id="draw-hint">{drawBlocker || t.drawHint}</p>
      </div>)}

      <button type="button" className="quiet" disabled={busy} onClick={() => run({ type: "joining", open: !manager.joining })}>
        {manager.joining ? t.closeEntry : t.openEntry}
      </button>
    </section>}

    {ownLink && <section className="keep composer" aria-labelledby="keep-title">
      <h2 id="keep-title">{t.personalTitle}</h2>
      <p>{t.personalNote}</p>
      <label>{t.personalInput}<input readOnly value={ownLink} onFocus={select} /></label>
      <div className="room-actions">
        <button type="button" onClick={() => copy(ownLink, "own")}>{t.personalCopy}</button>
        {copied === "own" && <p role="status" data-kind="ok">{t.personalCopied}</p>}
      </div>
    </section>}

    {legacyCode && <button type="button" onClick={() => {
      setCodeError("");
      codeDialog.current?.showModal();
    }}>{t.chooseCode}</button>}

    <details className="room-management composer" onToggle={event => {
      if (event.currentTarget.open) void reload().catch(cause => setError(describeRequestError(cause, locale)));
    }}>
      <summary>{t.management}</summary>
      {manager && <>
        {pending.length > 0 && <>
          <h2>{t.requests} · {pending.length}</h2>
          {pending.map(person => <div className="room-person" key={person.id}>
            <span>{person.name}</span>
            <div className="room-actions">
              <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: true })}>{t.approve}</button>
              <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: false })}>{t.decline}</button>
            </div>
          </div>)}
        </>}
        <h2>{t.personalLinks}</h2>
        <p className="hint">{t.recoveryNote}</p>
        {approved.map(person => <div className="room-person" key={person.id}>
          <span>{person.name}{person.host ? " · " + t.hostLabel : ""}</span>
          <button type="button" disabled={busy} onClick={() => run({ type: "recovery", member: person.id })}>{t.issueRecovery}</button>
        </div>)}
        {memberLink && <>
          <label>{t.memberLink} · {memberLink.name}<input readOnly value={memberLink.url} onFocus={select} /></label>
          <div className="room-actions">
            <button type="button" onClick={() => copy(memberLink.url, "member")}>{t.copyRecovery}</button>
            {copied === "member" && <p role="status" data-kind="ok">{t.copiedRecovery}</p>}
          </div>
        </>}
        {manager.drawn && <p>{t.drawDone}</p>}
        <div className="room-actions">
          {confirm === "close" ? <>
            <p>{t.closeWarning}</p>
            <button type="button" disabled={busy} onClick={() => run({ type: "close" })}>{t.closeConfirm}</button>
            <button type="button" onClick={() => setConfirm("")}>{t.cancel}</button>
          </> : <button type="button" className="quiet" onClick={() => setConfirm("close")}>{t.closeRoom}</button>}
        </div>
      </>}
    </details>
  </>;
}
