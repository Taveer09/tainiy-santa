"use client";

import { useEffect, useRef, useState } from "react";
import type { Classmate, Message, Thread, Wishlist } from "../contracts";
import { api, RequestError } from "./request";

const dateLabel = (date: string) => new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "Asia/Oral" }).format(new Date(date));
type Roster = { me: { id: string; name: string }; members: Classmate[] };
type Screen = "class" | "wishlist" | "mail";

function Composer({ label, action, send }: { label: string; action: string; send: (body: string, key: string) => Promise<void> }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);
  return <form className="composer" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await send(body, key.current ??= crypto.randomUUID());
      key.current = null;
      setBody("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }}>
    <label>{label}<textarea required maxLength={500} value={body} disabled={busy} onChange={event => {
      key.current = null;
      setBody(event.target.value);
    }} /></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy || !body.trim()}>{busy ? "Отправляем…" : action}</button>
  </form>;
}

function WishlistEditor({ initial, onSave }: { initial: Wishlist; onSave: (value: Wishlist) => void }) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const saved = await api<Wishlist>("me/wishlist", "PUT", draft);
      setDraft(saved);
      onSave(saved);
      setStatus("Вишлист сохранён");
    } catch (cause) { setStatus((cause as Error).message); }
    finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      {draft.items.map((item, index) => <div className="paper gift" key={item.id}>
        <div className="row"><strong>Идея {index + 1}</strong><button type="button" className="quiet" onClick={() => {
          setDraft({ ...draft, items: draft.items.filter(other => other.id !== item.id) });
        }}>Удалить</button></div>
        {([
          ["title", "Название", 120],
          ["url", "Ссылка", 2048],
          ["note", "Уточнение", 300],
        ] as const).map(([field, label, limit]) => <label key={field}>{label}
          <input type={field === "url" ? "url" : "text"} required={field === "title"} maxLength={limit} value={item[field] ?? ""} onChange={event => {
            const value = event.target.value;
            setDraft({ ...draft, items: draft.items.map(other => other.id === item.id ? { ...other, [field]: value } : other) });
          }} />
        </label>)}
      </div>)}
      <button type="button" disabled={draft.items.length >= 12} onClick={() => {
        setDraft({ ...draft, items: [...draft.items, { id: crypto.randomUUID(), title: "" }] });
      }}>＋ Добавить идею</button>
      <label>Что лучше не дарить<textarea maxLength={500} value={draft.avoid} onChange={event => setDraft({ ...draft, avoid: event.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={draft.surprise} onChange={event => setDraft({ ...draft, surprise: event.target.checked })} /> Сюрприз тоже ок</label>
      <button className="primary">{busy ? "Сохраняем…" : "Сохранить вишлист"}</button>
      <p role="status">{status}</p>
    </fieldset>
  </form>;
}

export default function Home() {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [screen, setScreen] = useState<Screen>("class");
  const [profile, setProfile] = useState<(Wishlist & Classmate) | null>(null);
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [conversation, setConversation] = useState<{ thread: Thread; messages: Message[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [initial, setInitial] = useState(true);
  const [error, setError] = useState("");
  const [guest, setGuest] = useState(false);

  useEffect(() => {
    api<Roster>("class").then(setRoster).catch(cause => {
      if (cause instanceof RequestError && cause.status === 401) setGuest(true);
      else setError((cause as Error).message);
    }).finally(() => setInitial(false));
  }, []);

  async function load(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (cause) {
      if (cause instanceof RequestError && cause.status === 401) setRoster(null);
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }

  async function navigate(next: Screen) {
    await load(async () => {
      if (next === "wishlist") setWishlist(await api<Wishlist>("me/wishlist"));
      if (next === "mail") setThreads(await api<Thread[]>("threads"));
      setScreen(next);
      setProfile(null);
      setConversation(null);
    });
  }

  if (!roster) return <main className="welcome">
    <div className="postmark" aria-hidden="true">❄</div>
    <p className="eyebrow">Новогодняя почта НИШ</p>
    <h1>Тайный Санта</h1>
    {initial ? <p role="status">Открываем почту…</p> : <p>Для входа открой личное приглашение от организатора.</p>}
    {error && <p role="alert" className="error">{error} <button onClick={() => location.reload()}>Обновить</button></p>}
    {(guest || error) && <a href="/join">Помощь со входом</a>}
  </main>;

  return <>
    <header><div className="top">
      <div className="brand"><span aria-hidden="true">❄</span> Тайный Санта</div>
      <button className="quiet" disabled={busy} onClick={() => load(async () => {
        await api("session", "DELETE");
        location.replace("/join");
      })}>Выйти · {roster.me.name}</button>
    </div></header>
    <main className="shell">
      <nav aria-label="Разделы">
        {([["class", "Класс"], ["wishlist", "Мой вишлист"], ["mail", "Почта"]] as const).map(([id, label]) =>
          <button key={id} aria-current={screen === id ? "page" : undefined} disabled={busy} onClick={() => navigate(id)}>{label}</button>
        )}
      </nav>
      {error && <p role="alert" className="error">{error}</p>}
      {screen === "class" && !profile && <>
        <section className="masthead">
          <div><p className="eyebrow">Новогодняя почта НИШ</p><h1>Письма с желаниями</h1>
          <p>Открой конверт, чтобы посмотреть вишлист одноклассника.</p></div>
          <span className="postmark" aria-hidden="true">❄</span>
        </section>
        <div className="envelopes">{roster.members.map(member => <button className="envelope" key={member.id} disabled={busy} onClick={() =>
          member.id === roster.me.id ? navigate("wishlist") : load(async () => setProfile(await api("class/" + member.id)))
        }>
          <span className="envelope-flap" aria-hidden="true" /><span className="seal" aria-hidden="true">✦</span>
          <strong>{member.name}{member.id === roster.me.id ? " · ты" : ""}</strong>
          <small>{member.updated ? dateLabel(member.updated) : "Пока без пожеланий"}</small>
        </button>)}</div>
      </>}
      {screen === "class" && profile && <section className="detail">
        <button className="quiet" onClick={() => setProfile(null)}>← Все конверты</button>
        <h1>{profile.name}</h1>
        <p>{profile.updated ? "Обновлено " + dateLabel(profile.updated) : "Вишлист пока пуст."}</p>
        {profile.items.map(item => <div className="paper gift" key={item.id}>
          <strong>{item.title}</strong>
          {item.note && <p>{item.note}</p>}
          {item.url && <a href={item.url} target="_blank" rel="noreferrer">Открыть ссылку ↗</a>}
        </div>)}
        {profile.surprise && <p>Сюрприз тоже ок.</p>}
        {profile.avoid && <div className="paper gift"><strong>Что лучше не дарить</strong><p>{profile.avoid}</p></div>}
        <p className="hint">Для получателя ты — «Анонимный Санта». У владельца базы есть технический доступ к переписке.</p>
        <Composer key={profile.id} label="Анонимный вопрос" action="Отправить вопрос" send={async (body, key) => {
          await api("threads", "POST", { recipientId: profile.id, body }, key);
          await navigate("mail");
        }} />
      </section>}
      {screen === "wishlist" && wishlist && <section className="detail">
        <h1>Мой вишлист</h1>
        <WishlistEditor initial={wishlist} onSave={saved => {
          setWishlist(saved);
          setRoster(current => current && {
            ...current, members: current.members.map(member => member.id === current.me.id ? { ...member, updated: saved.updated ?? null } : member),
          });
        }} />
      </section>}
      {screen === "mail" && <section className="detail">
        {!conversation ? <>
          <div className="row"><h1>Почта</h1><button disabled={busy} onClick={() => navigate("mail")}>Обновить</button></div>
          {!threads.length && <p>Писем пока нет. Задать вопрос можно из чужого вишлиста.</p>}
          {threads.map(thread => <button className="thread paper" key={thread.id} disabled={busy} onClick={() =>
            load(async () => setConversation(await api("threads/" + thread.id)))
          }><strong>{thread.name}</strong><small>{thread.incoming ? "Входящие" : "Отправленные"}</small></button>)}
        </> : <>
          <div className="row">
            <button className="quiet" disabled={busy} onClick={() => navigate("mail")}>← К письмам</button>
            <button disabled={busy} onClick={() => load(async () => setConversation(await api("threads/" + conversation.thread.id)))}>Обновить</button>
          </div>
          <h1>{conversation.thread.name}</h1>
          <div className="messages">{conversation.messages.map(message => <div key={message.id} className={message.mine ? "paper message mine" : "paper message"}>
            <small>{message.mine ? "Ты" : conversation.thread.name}</small><p>{message.body}</p>
          </div>)}</div>
          <Composer key={conversation.thread.id} label="Сообщение" action="Отправить" send={async (body, key) => {
            const path = "threads/" + conversation.thread.id;
            await api(path + "/messages", "POST", { body }, key);
            setConversation(await api(path));
          }} />
        </>}
      </section>}
    </main>
  </>;
}
