"use client";

import { useEffect, useRef, useState } from "react";
import type { RoomMember, RoomSummary } from "../../contracts";
import { api } from "../request";
import { groupInviteUrl } from "../../product/invites";
import { RoomInviteQr } from "./invite-qr";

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

const pollEvery = 10_000;
const select = (event: React.FocusEvent<HTMLInputElement>) => event.currentTarget.select();

/* The organizer's side of a room: inviting comes first, the rest of the controls fold away below. */
export function RoomManagement({ room, onChange, onMembers, onClose }: {
  room: RoomSummary;
  onChange: () => void;
  onMembers: () => void;
  onClose: () => void;
}) {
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
      setCodeError((cause as Error).message);
    } finally {
      setCodeBusy(false);
    }
  }

  async function reload() {
    const next = await api<Manager>(path);
    setManager(next);
    const count = next.members.filter(person => person.status === "approved").length;
    if (known.current !== null && known.current !== count) onMembers();
    known.current = count;
  }

  /* While people are still arriving, the list follows them without a refresh button. */
  const drawn = manager?.drawn ?? room.drawn;
  useEffect(() => {
    let stopped = false;
    const quiet = () => { if (!stopped && document.visibilityState === "visible") void reload().catch(() => undefined); };
    void reload().catch(cause => { if (!stopped) setError((cause as Error).message); });
    if (drawn) return () => { stopped = true; };
    const timer = window.setInterval(quiet, pollEvery);
    document.addEventListener("visibilitychange", quiet);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", quiet);
    };
    // reload reads only refs and setters; the poll restarts when the room changes or the draw happens.
  }, [path, drawn]);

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
        setMemberLink({ name: member?.name ?? "участник", url: `${baseUrl}/rooms/${room.id}#token=${token}` });
      } else {
        onChange();
        await reload();
      }
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function copy(value: string, what: Copied) {
    setError("");
    try {
      await navigator.clipboard.writeText(value);
      setCopied(what);
    } catch {
      setError("Не удалось скопировать автоматически. Выдели ссылку и скопируй вручную.");
    }
  }

  const sharedLink = manager ? groupInviteUrl(baseUrl, manager.code) : "";
  const pending = manager?.members.filter(person => person.status === "pending") ?? [];
  const approved = manager?.members.filter(person => person.status === "approved") ?? [];
  const drawBlocker = pending.length ? `Сначала разбери заявки: ${pending.length}.` :
    approved.length < 2 ? "Для жеребьёвки нужны хотя бы двое — отправь группе ссылку выше." : "";

  return <>
    <dialog ref={codeDialog} className="room-code-dialog composer" aria-labelledby="room-code-title"
      onCancel={event => { if (codeBusy) event.preventDefault(); }}>
      <div className="room-code-heading">
        <h2 id="room-code-title">Код комнаты</h2>
        <button type="button" className="quiet" aria-label="Закрыть" disabled={codeBusy}
          onClick={() => codeDialog.current?.close()}>×</button>
      </div>
      <p>Оставь старый код или замени его кодом из 5 знаков.</p>
      <p className="hint">После замены отправь группе новую ссылку. Старый код и старая ссылка для группы перестанут работать.</p>
      {codeError && <p role="alert" className="error">{codeError}</p>}
      <div className="room-actions">
        <button type="button" className="primary" disabled={codeBusy} onClick={shortenCode}>
          {codeBusy ? "Меняем код…" : "Получить короткий код"}
        </button>
        <button type="button" disabled={codeBusy} onClick={() => {
          try { localStorage.setItem(keepCodeKey, legacyCode); } catch { /* storage is optional */ }
          codeDialog.current?.close();
        }}>Оставить старый код</button>
      </div>
    </dialog>
    {error && <p className="error" role="alert">{error}</p>}

    {manager && !manager.drawn && <section className="invite composer" aria-labelledby="invite-title">
      <h2 id="invite-title">Позови группу</h2>
      <p>{manager.joining
        ? "Отправь ссылку в общий чат. Кто откроет её и впишет имя, сразу окажется в комнате."
        : "Вход по коду закрыт: новые люди не смогут войти, пока ты его не откроешь."}</p>
      <div className="room-fields">
        <label>Код комнаты<input className="code" readOnly value={manager.code} onFocus={select} /></label>
        <label>Ссылка для группы<input readOnly value={sharedLink} onFocus={select} /></label>
      </div>
      <div className="room-actions">
        {canShare && sharedLink && <button type="button" className="primary" onClick={() => {
          navigator.share({ title: room.title, text: `Заходи в «${room.title}» — играем в Тайного Санту`, url: sharedLink }).catch(() => undefined);
        }}>Поделиться ссылкой</button>}
        <button type="button" disabled={!sharedLink} className={canShare ? undefined : "primary"} onClick={() => copy(sharedLink, "group")}>Скопировать ссылку</button>
        <RoomInviteQr key={sharedLink} invite={sharedLink} origin={baseUrl} />
        <span className="tally">В комнате: {approved.length}</span>
      </div>
      {copied === "group" && <p role="status" data-kind="ok">Ссылка скопирована — вставь её в чат группы.</p>}

      {manager.drawing && (confirm === "draw" ? <div className="confirm">
        <p>Провести жеребьёвку для {approved.length} человек? Пары закрепятся, и войти по коду больше будет нельзя.</p>
        <div className="room-actions">
          <button type="button" className="primary" disabled={busy} onClick={() => run({ type: "draw" })}>Да, провести</button>
          <button type="button" disabled={busy} onClick={() => setConfirm("")}>Подождать ещё</button>
        </div>
      </div> : <div className="room-actions draw">
        <button type="button" className="primary" disabled={busy || Boolean(drawBlocker)} aria-describedby="draw-hint"
          onClick={() => setConfirm("draw")}>Провести жеребьёвку</button>
        <p className="hint" id="draw-hint">{drawBlocker || "Когда все войдут: каждый сразу увидит, кому дарит."}</p>
      </div>)}

      <button type="button" className="quiet" disabled={busy} onClick={() => run({ type: "joining", open: !manager.joining })}>
        {manager.joining ? "Закрыть вход по коду" : "Открыть вход по коду"}
      </button>
    </section>}

    {ownLink && <section className="keep composer" aria-labelledby="keep-title">
      <h2 id="keep-title">Сохрани свою личную ссылку</h2>
      <p>По ней ты вернёшься в комнату организатором с телефона, другого браузера или после очистки истории. Новую можно выдать себе в «Управлении комнатой».</p>
      <label>Твоя личная ссылка восстановления<input readOnly value={ownLink} onFocus={select} /></label>
      <div className="room-actions">
        <button type="button" onClick={() => copy(ownLink, "own")}>Скопировать мою ссылку</button>
        {copied === "own" && <p role="status" data-kind="ok">Скопировано. Сохрани её в заметках или отправь себе.</p>}
      </div>
    </section>}

    {legacyCode && <button type="button" onClick={() => {
      setCodeError("");
      codeDialog.current?.showModal();
    }}>Выбрать код комнаты</button>}

    <details className="room-management composer" onToggle={event => {
      if (event.currentTarget.open) void reload().catch(cause => setError((cause as Error).message));
    }}>
      <summary>Управление комнатой</summary>
      {manager && <>
        {pending.length > 0 && <>
          <h2>Заявки · {pending.length}</h2>
          {pending.map(person => <div className="room-person" key={person.id}>
            <span>{person.name}</span>
            <div className="room-actions">
              <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: true })}>Принять</button>
              <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: false })}>Отклонить</button>
            </div>
          </div>)}
        </>}
        <h2>Личные ссылки</h2>
        <p className="hint">Ссылка начинает восстановление. Участник подтвердит его на своём устройстве. Свою ссылку никому не передавай.</p>
        {approved.map(person => <div className="room-person" key={person.id}>
          <span>{person.name}{person.host ? " · организатор" : ""}</span>
          <button type="button" disabled={busy} onClick={() => run({ type: "recovery", member: person.id })}>Выдать ссылку</button>
        </div>)}
        {memberLink && <>
          <label>Личная ссылка · {memberLink.name}<input readOnly value={memberLink.url} onFocus={select} /></label>
          <div className="room-actions">
            <button type="button" onClick={() => copy(memberLink.url, "member")}>Скопировать личную ссылку</button>
            {copied === "member" && <p role="status" data-kind="ok">Личная ссылка скопирована</p>}
          </div>
        </>}
        {manager.drawn && <p>Жеребьёвка прошла. Каждый видит своего получателя.</p>}
        <div className="room-actions">
          {confirm === "close" ? <>
            <p>После закрытия участники потеряют доступ к комнате.</p>
            <button type="button" disabled={busy} onClick={() => run({ type: "close" })}>Подтвердить закрытие</button>
            <button type="button" onClick={() => setConfirm("")}>Отмена</button>
          </> : <button type="button" className="quiet" onClick={() => setConfirm("close")}>Закрыть комнату</button>}
        </div>
      </>}
    </details>
  </>;
}
