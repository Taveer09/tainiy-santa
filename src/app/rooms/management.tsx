"use client";

import { useEffect, useState } from "react";
import type { RoomMember, RoomSummary } from "../../contracts";
import { api } from "../request";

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

export function RoomManagement({ room, onChange, onClose }: {
  room: RoomSummary;
  onChange: () => void;
  onClose: () => void;
}) {
  const path = `rooms/${room.id}/manage`;
  const [manager, setManager] = useState<Manager | null>(null);
  const [link, setLink] = useState<{ label: string; url: string } | null>(null);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [baseUrl, setBaseUrl] = useState("");

  useEffect(() => {
    setBaseUrl(location.origin);
    try {
      const token = sessionStorage.getItem("santa:room-recovery:" + room.id);
      if (token) setLink({ label: "Твоя личная ссылка восстановления", url: `${location.origin}/rooms/${room.id}#token=${token}` });
    } catch { /* storage is optional */ }
  }, [room.id]);

  async function reload() {
    setError("");
    setManager(await api<Manager>(path));
  }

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
      if (command.type === "recovery" && token) {
        const member = manager?.members.find(person => person.id === command.member);
        setLink({ label: `Личная ссылка · ${member?.name ?? "участник"}`, url: `${baseUrl}/rooms/${room.id}#token=${token}` });
      } else {
        onChange();
        await reload();
      }
    } catch (cause) { setError((cause as Error).message); }
    finally { setBusy(false); }
  }

  async function copy(value: string, text: string) {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(text);
    } catch {
      setError("Не удалось скопировать автоматически. Выдели ссылку и скопируй вручную.");
    }
  }

  const sharedLink = manager ? `${baseUrl}/rooms?code=${manager.code}` : "";
  const pending = manager?.members.filter(person => person.status === "pending") ?? [];
  return <details className="room-management composer" onToggle={event => {
    if (event.currentTarget.open) void reload().catch(cause => setError((cause as Error).message));
  }}>
    <summary>Управление комнатой{link?.label.startsWith("Твоя") ? " · сохрани ссылку восстановления" : ""}</summary>
    {error && <p className="error" role="alert">{error}</p>}
    {manager && <>
      <div className="room-fields">
        <label>Код комнаты<input readOnly value={manager.code} /></label>
        <label>Ссылка для группы<input readOnly value={sharedLink} /></label>
      </div>
      <div className="room-actions">
        <button type="button" onClick={() => copy(sharedLink, "Ссылка для группы скопирована")}>Скопировать ссылку</button>
        {!manager.drawn && <button type="button" disabled={busy} onClick={() => run({ type: "joining", open: !manager.joining })}>
          {manager.joining ? "Закрыть приём заявок" : "Открыть приём заявок"}
        </button>}
      </div>
      <div className="room-actions">
        <strong>Заявки · {pending.length}</strong>
        <button type="button" disabled={busy} onClick={() => reload().catch(cause => setError((cause as Error).message))}>Обновить заявки</button>
      </div>
      {pending.map(person => <div className="room-person" key={person.id}>
        <span>{person.name}</span>
        <div className="room-actions">
          <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: true })}>Принять</button>
          <button type="button" disabled={busy} onClick={() => run({ type: "approval", member: person.id, approve: false })}>Отклонить</button>
        </div>
      </div>)}
      <h2>Личные ссылки</h2>
      <p className="hint">Ссылка восстанавливает доступ к профилю. Отправляй её только этому участнику.</p>
      {manager.members.filter(person => person.status === "approved").map(person => <div className="room-person" key={person.id}>
        <span>{person.name}{person.host ? " · организатор" : ""}</span>
        <button type="button" disabled={busy} onClick={() => run({ type: "recovery", member: person.id })}>Выдать ссылку</button>
      </div>)}
      {manager.drawing && !manager.drawn && <div className="room-actions">
        <button type="button" className="primary" disabled={busy || pending.length > 0 || manager.members.length < 2}
          onClick={() => run({ type: "draw" })}>Провести жеребьёвку</button>
        <p className="hint">Жеребьёвка закрепит пары и закроет приём заявок.</p>
      </div>}
      {manager.drawn && <p>Жеребьёвка прошла. Каждый видит своего получателя.</p>}
    </>}
    {link && <>
      <label>{link.label}<input readOnly value={link.url} /></label>
      <button type="button" onClick={() => copy(link.url, "Личная ссылка скопирована")}>Скопировать личную ссылку</button>
    </>}
    {copied && <p role="status">{copied}</p>}
    {manager && <div className="room-actions">
      {confirmClose ? <>
        <p>После закрытия участники потеряют доступ к комнате.</p>
        <button type="button" disabled={busy} onClick={() => run({ type: "close" })}>Подтвердить закрытие</button>
        <button type="button" onClick={() => setConfirmClose(false)}>Отмена</button>
      </> : <button type="button" className="quiet" onClick={() => setConfirmClose(true)}>Закрыть комнату</button>}
    </div>}
  </details>;
}
