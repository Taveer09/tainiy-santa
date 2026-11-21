"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import type { Classmate, Message, RoomSummary, Thread, Wishlist } from "../contracts";
import { api, RequestError } from "./request";
import { InstalledInvitation, PushSettings } from "./push-settings";
import { RoomsOverview } from "./rooms/overview";
import { RoomManagement } from "./rooms/management";
import { AsciiTree, Cipher, Entrance, Garland, Sprite, look, motionOn, useExchange } from "./scene";
import { useHorrorPreviewPermission } from "./vinyl";

const dateLabel = (date: string) => new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "Asia/Oral" }).format(new Date(date));
const plural = (count: number, one: string, few: string, many: string) =>
  count % 10 === 1 && count % 100 !== 11 ? one : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? few : many;
type Roster = { me: { id: string; name: string }; members: Classmate[]; room?: RoomSummary; canPreviewHorror?: boolean; canViewRooms?: boolean };
type Pending = { pending: true; title: string };
type Screen = "class" | "wishlist" | "mail";

/* The opened envelope grows into the letter and shrinks back. Skipped when effects are off or unsupported. */
function morph(update: () => void) {
  if (!document.startViewTransition || !motionOn()) return update();
  const transition = document.startViewTransition(() => flushSync(update));
  transition.ready.catch(() => undefined);
  transition.finished.catch(() => undefined);
}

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
    <div className="composer-foot">
      <span className="count" aria-hidden="true">{body.length}/500</span>
      <button className="primary" disabled={busy || !body.trim()}>{busy ? "Отправляем…" : action}</button>
    </div>
  </form>;
}

function WishlistEditor({ initial, onSave, onDirty, persist }: { initial: Wishlist; onSave: (value: Wishlist) => void; onDirty: (dirty: boolean) => void; persist: (value: Wishlist) => Promise<Wishlist> }) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [seals, setSeals] = useState(0);
  const [busy, setBusy] = useState(false);
  const dirty = draft !== saved;
  useEffect(() => { onDirty(dirty); }, [dirty, onDirty]);
  useEffect(() => () => onDirty(false), [onDirty]);
  return <form onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    setFailed(false);
    try {
      const stored = await persist(draft);
      setDraft(stored);
      setSaved(stored);
      onSave(stored);
      setStatus("Вишлист сохранён");
      setSeals(count => count + 1);
    } catch (cause) {
      setStatus((cause as Error).message);
      setFailed(true);
    } finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      <div className="sheet editor">
        {seals > 0 && !dirty && <span className="stamp" key={seals} aria-hidden="true"><Sprite name="star" /></span>}
        {!draft.items.length && <p className="blank">Список пока пуст. Добавь первую идею.</p>}
        {draft.items.map((item, index) => <div className="idea" key={item.id}>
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
        <div className="row add">
          <button type="button" disabled={draft.items.length >= 12} onClick={() => {
            setDraft({ ...draft, items: [...draft.items, { id: crypto.randomUUID(), title: "" }] });
          }}>+ Добавить идею</button>
          <span className="count" aria-hidden="true">{draft.items.length}/12</span>
        </div>
        <label>Что лучше не дарить<textarea maxLength={500} value={draft.avoid} onChange={event => setDraft({ ...draft, avoid: event.target.value })} /></label>
        <label className="check"><input type="checkbox" checked={draft.surprise} onChange={event => setDraft({ ...draft, surprise: event.target.checked })} /> Сюрприз тоже ок</label>
      </div>
      <div className="save">
        <button className="primary">{busy ? "Сохраняем…" : "Сохранить вишлист"}</button>
        <p role="status" data-kind={failed ? "err" : dirty ? "wait" : "ok"}>{failed ? status : dirty ? "Есть несохранённые изменения" : status}</p>
      </div>
    </fieldset>
  </form>;
}

/* The envelopes swing onto the string once per visit; coming back from a letter shows them at rest. */
let hung = false;
const delays = [0, 50, 95, 135, 170, 200, 225, 245, 260];
const recentWishlistWindow = 24 * 60 * 60 * 1000;

function Envelopes({ roster, busy, opening, named, target, open }: { roster: Roster; busy: boolean; opening: string | null; named: string | null; target?: string; open: (member: Classmate) => void }) {
  const [intro] = useState(() => !hung);
  useEffect(() => { hung = true; }, []);
  const now = Date.now();
  return <div className={intro ? "envelopes intro" : "envelopes"}>{roster.members.map((member, index) => {
    const { tone, emblem, tilt } = look(member.id);
    const age = member.updated ? now - Date.parse(member.updated) : Infinity;
    const recent = age >= 0 && age < recentWishlistWindow;
    return <button className="envelope" key={member.id} disabled={busy} data-tone={tone} data-state={member.updated ? "sealed" : "empty"}
      data-opening={opening === member.id || undefined} data-recent={recent || undefined} onClick={() => open(member)}
      style={{ "--tilt": tilt + "deg", "--delay": delays[Math.min(index, delays.length - 1)] + "ms" } as CSSProperties}>
      <span className="cord" aria-hidden="true">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none"><path d="M0 2Q50 30 100 2" /></svg>
        <b className={"bulb k" + index * 2 % 4} /><b className={"bulb k" + (index * 2 + 1) % 4} />
      </span>
      <span className="hang">
        <span className="pin" aria-hidden="true" />
        <span className="env" style={named === member.id ? { viewTransitionName: "letter" } : undefined}>
          <span className="flap" aria-hidden="true" />
          {member.updated && <span className="seal" aria-hidden="true"><Sprite name={emblem} /></span>}
          <strong>{member.name}</strong>
          {member.id === roster.me.id && <span className="you"><span className="sr"> · </span>ты</span>}
          {member.id === target && <span className="you target"><span className="sr"> · </span>ты даришь</span>}
        </span>
        <small>{recent ? <span className="wishlist-updated">Вишлист обновлён</span> :
          member.updated ? dateLabel(member.updated) : "Пока без пожеланий"}</small>
      </span>
    </button>;
  })}</div>;
}

export function Board({ roomId, showRooms = false }: { roomId?: string; showRooms?: boolean }) {
  const request = useCallback<typeof api>((path, method, body, key) =>
    api(roomId ? `rooms/${roomId}/${path}` : path, method, body, key), [roomId]);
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
  const [pending, setPending] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [named, setNamed] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const mailLinkHandled = useRef(false);
  const unsaved = useRef(false);
  const markUnsaved = useCallback((dirty: boolean) => { unsaved.current = dirty; }, []);
  useHorrorPreviewPermission(!roomId && !guest && roster?.canPreviewHorror === true);

  /* The class swaps gifts on 25 December in Oral, a room counts to its own date, everything else to New Year. */
  const exchangeDate = roster?.room?.exchangeDate;
  const inRoom = Boolean(roster?.room);
  useExchange(!roster ? null : inRoom
    ? exchangeDate ? { at: new Date(exchangeDate + "T00:00:00").getTime(), label: "до обмена", spoken: "До обмена подарками" } : null
    : { at: Date.parse("2026-12-25T00:00:00+05:00"), label: "до обмена", spoken: "До обмена подарками 25 декабря по времени Орала" });

  const roomTitle = roster?.room?.title;
  useEffect(() => {
    if (!roomTitle) return;
    const previous = document.title;
    document.title = roomTitle + " · Тайный Санта";
    return () => { document.title = previous; };
  }, [roomTitle]);

  /* The wishlist draft lives only in its form, so leaving it with unsaved edits asks first. */
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (unsaved.current) event.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);
  const mayLeave = () => {
    if (unsaved.current && !confirm("В вишлисте есть несохранённые изменения. Уйти без сохранения?")) return false;
    unsaved.current = false;
    return true;
  };

  useEffect(() => {
    let cancelled = false;
    let retry: number | undefined;
    async function read() {
      setError("");
      setGuest(false);
      try {
        const result = await request<Roster | Pending>("class");
        if (cancelled) return;
        if ("pending" in result) {
          setPending(result.title);
          retry = window.setTimeout(read, 4000);
        } else {
          setPending("");
          setRoster(result);
        }
      } catch (cause) {
        if (cancelled) return;
        setPending("");
        if (roomId && cause instanceof RequestError && [401, 403, 410].includes(cause.status)) setRoster(null);
        if (cause instanceof RequestError && cause.status === 401) setGuest(true);
        else setError((cause as Error).message);
      } finally {
        if (!cancelled) setInitial(false);
      }
    }
    void read();
    return () => { cancelled = true; window.clearTimeout(retry); };
  }, [request, refresh, roomId]);

  const load = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (cause) {
      if (cause instanceof RequestError && (cause.status === 401 || (roomId && cause.status === 410))) setRoster(null);
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }, [roomId]);

  const navigate = useCallback(async (next: Screen) => {
    if (unsaved.current && !confirm("В вишлисте есть несохранённые изменения. Уйти без сохранения?")) return;
    unsaved.current = false;
    await load(async () => {
      if (next === "wishlist") setWishlist(await request<Wishlist>("me/wishlist"));
      if (next === "mail") setThreads(await request<Thread[]>("threads"));
      setScreen(next);
      setProfile(null);
      setConversation(null);
    });
  }, [load, request]);

  /* Mail and the room follow along by themselves while the tab is open; the refresh buttons stay as a fallback. */
  const live = useRef({ screen, thread: conversation?.thread.id, busy });
  useEffect(() => { live.current = { screen, thread: conversation?.thread.id, busy }; });
  const signedIn = roster !== null;
  useEffect(() => {
    if (!signedIn) return;
    const tick = async () => {
      const { screen, thread, busy } = live.current;
      if (document.visibilityState !== "visible" || busy || unsaved.current) return;
      try {
        if (screen === "class") setRefresh(value => value + 1);
        else if (screen === "mail" && thread) {
          const next = await request<{ thread: Thread; messages: Message[] }>("threads/" + thread);
          if (live.current.thread === thread) setConversation(next);
        } else if (screen === "mail") {
          const next = await request<Thread[]>("threads");
          if (live.current.screen === "mail" && !live.current.thread) setThreads(next);
        }
      } catch { /* the next tick or the button tries again */ }
    };
    const timer = window.setInterval(tick, 30_000);
    const back = () => { if (document.visibilityState === "visible") void tick(); };
    document.addEventListener("visibilitychange", back);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", back);
    };
  }, [signedIn, request]);

  useEffect(() => {
    if (!roster || mailLinkHandled.current || new URLSearchParams(location.search).get("mail") !== "1") return;
    mailLinkHandled.current = true;
    void navigate("mail");
  }, [roster, navigate]);

  if (roomId && !roster) return <main className="shell rooms-shell">
    <a href="/rooms">← Комнаты</a>
    <h1>{pending || "Тайный Санта"}</h1>
    {initial && <p role="status">Открываем комнату…</p>}
    {pending && <p role="status">Заявка отправлена. Комната откроется автоматически, когда организатор её подтвердит.</p>}
    {guest && <p>Войди по коду комнаты или открой личную ссылку восстановления.</p>}
    {error && <div role="alert">
      <p className="error">{error}</p>
      <button type="button" onClick={() => { setInitial(true); setError(""); setRefresh(value => value + 1); }}>Повторить</button>
    </div>}
  </main>;

  if (!roster) {
    /* Until the session check answers, only a neutral status shows, so a returning classmate never sees the pitch flash by. */
    const landing = showRooms && !initial && !error;
    return <Entrance
      lede={landing ? "Новогодняя почта для своей группы: вишлисты в конвертах, анонимные вопросы Санте и жеребьёвка — на сайте или вживую." : undefined}
      log={initial ? [["wait", "открываем почту"]] : error ? [["err", "почта не открылась"]] : landing ? [
        ["step", "создай комнату и отправь ссылку группе"],
        ["step", "каждый пишет письмо с желаниями"],
        ["step", "после жеребьёвки читаешь письмо своего получателя и спрашиваешь анонимно"],
      ] : [["wait", "ждём приглашение"]]}>
      {initial ? <p role="status">Открываем почту…</p> : !landing && <p>Для входа открой личное приглашение от организатора.</p>}
      {error && <p role="alert" className="error">{error} <button onClick={() => location.reload()}>Обновить</button></p>}
      {showRooms && !initial && <div className="room-links">
        <a className="room-link primary" href="/rooms?mode=create">Создать комнату</a>
        <a className="room-link" href="/rooms">Войти по коду</a>
      </div>}
      {landing && <p className="hint">Есть личная ссылка от организатора? Просто открой её — почта откроется сама.</p>}
      {guest && <InstalledInvitation />}
    </Entrance>;
  }

  const room = roster.room;
  const filled = roster.members.filter(member => member.updated).length;
  const mine = roster.members.find(member => member.id === roster.me.id);
  const recipient = room?.recipient ? roster.members.find(member => member.id === room.recipient?.id) ?? { ...room.recipient, updated: null } : null;
  const style = profile && look(profile.id);
  const openLetter = (member: Classmate) => {
    if (member.id === roster.me.id) return void navigate("wishlist");
    setNamed(member.id);
    setOpening(member.id);
    void load(async () => {
      try {
        const letter = await request<Wishlist & Classmate>("class/" + member.id);
        morph(() => setProfile(letter));
      } finally { setOpening(null); }
    });
  };

  return <>
    <header className="bar"><div className="bar-in">
      <div className="brand" data-busy={busy || undefined}><Sprite name="flake" /> {room ? room.title : "Тайный Санта"}</div>
      <button className="quiet" disabled={busy} onClick={() => mayLeave() && load(async () => {
        await request("session", "DELETE");
        location.replace(room ? "/rooms" : "/join");
      })}>Выйти · {roster.me.name}</button>
    </div></header>
    <main className="shell">
      <nav aria-label="Разделы" className="tabs">
        {([["class", room ? "Комната" : "Класс"], ["wishlist", "Мой вишлист"], ["mail", "Почта"]] as const).map(([id, label]) =>
          <button key={id} aria-current={screen === id ? "page" : undefined} disabled={busy} onClick={() => navigate(id)}><span aria-hidden="true">~/</span>{label}</button>
        )}
      </nav>
      <Garland />
      {room && <aside className="room-meta" aria-label="О комнате">
        <a href="/rooms">← Комнаты</a>
        {room.exchangeDate && <span>Обмен {new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(room.exchangeDate))}</span>}
        {room.budget && <span>Бюджет {room.budget}</span>}
        <button type="button" className="quiet" onClick={() => setRefresh(value => value + 1)}>Обновить комнату</button>
      </aside>}
      {room?.host && <RoomManagement room={room} onChange={() => {
        setScreen("class"); setProfile(null); setConversation(null);
        setRefresh(value => value + 1);
      }} onMembers={() => setRefresh(value => value + 1)} onClose={() => location.replace("/rooms")} />}
      {error && <p role="alert" className="error">{error}</p>}
      {screen === "class" && !profile && <>
        {recipient && <section className="sheet recipient" aria-label="Твой получатель">
          <p className="recipient-name">Ты даришь: <strong>{recipient.name}</strong></p>
          <p className="meta">{recipient.updated
            ? `Это секрет до самого обмена. В письме — что ${recipient.name} хочет получить; спросить о подробностях можно анонимно.`
            : "Письмо пока пустое. Загляни позже или спроси анонимно, что подарить."}</p>
          <button type="button" className="primary" disabled={busy} onClick={() => openLetter(recipient)}>Открыть письмо</button>
        </section>}
        {room?.drawing && !room.drawn && !room.host && <p className="room-wait" role="status">Жеребьёвка ещё не прошла. Когда организатор её проведёт, здесь появится имя того, кому ты даришь.</p>}
        <section className="masthead">
          <div>
            <h1><span className="chevron" aria-hidden="true">&gt;</span>Письма с желаниями<span className="caret" aria-hidden="true" /></h1>
            <p>Открой конверт, чтобы посмотреть вишлист {room ? "участника" : "одноклассника"}.</p>
            <p className="tally">{roster.members.length} {plural(roster.members.length, "конверт", "конверта", "конвертов")} · {filled} с пожеланиями</p>
            {mine && !mine.updated && <p className="nudge">Твоё письмо пока пустое — Санте не от чего оттолкнуться.{" "}
              <button type="button" className="link" disabled={busy} onClick={() => navigate("wishlist")}>Заполнить вишлист →</button></p>}
          </div>
          <AsciiTree />
        </section>
        <Envelopes roster={roster} busy={busy} opening={opening} named={named} target={recipient?.id} open={openLetter} />
      </>}
      {screen === "class" && profile && style && <section className="detail reading">
        <button className="quiet back" onClick={() => morph(() => setProfile(null))}>← Все конверты</button>
        <article className="sheet letter" data-tone={style.tone}>
          <span className="postmark" aria-hidden="true"><Sprite name={style.emblem} /></span>
          <h1>{profile.name}</h1>
          <p className="meta">{profile.updated ? "Обновлено " + dateLabel(profile.updated) : "Вишлист пока пуст."}</p>
          {profile.items.length > 0 && <ul className="wishes">{profile.items.map(item => <li key={item.id}>
            <Sprite name="star" className="tick" />
            <strong>{item.title}</strong>
            {item.note && <p>{item.note}</p>}
            {item.url && <a href={item.url} target="_blank" rel="noreferrer">Открыть ссылку ↗</a>}
          </li>)}</ul>}
          {profile.surprise && <p className="rubber">Сюрприз тоже ок.</p>}
          {profile.avoid && <div className="avoid"><strong>Что лучше не дарить</strong><p>{profile.avoid}</p></div>}
        </article>
        <div className="ask">
          <Composer key={profile.id} label="Анонимный вопрос" action="Отправить вопрос" send={async (body, key) => {
            await request("threads", "POST", { recipientId: profile.id, body }, key);
            await navigate("mail");
          }} />
          <p className="hint">Для получателя ты — «Анонимный Санта». У владельца базы есть технический доступ к переписке.</p>
        </div>
      </section>}
      {screen === "wishlist" && wishlist && <section className="detail">
        <h1>Мой вишлист</h1>
        <WishlistEditor initial={wishlist} onDirty={markUnsaved} persist={draft => request<Wishlist>("me/wishlist", "PUT", draft)} onSave={saved => {
          setWishlist(saved);
          setRoster(current => current && {
            ...current, members: current.members.map(member => member.id === current.me.id ? { ...member, updated: saved.updated ?? null } : member),
          });
        }} />
      </section>}
      {screen === "mail" && <section className="detail">
        {!conversation ? <>
          <div className="row head"><h1>Почта</h1><button className="quiet" disabled={busy} onClick={() => navigate("mail")}>Обновить</button></div>
          <PushSettings request={request} />
          {!threads.length && <p className="blank">Писем пока нет. Задать вопрос можно из чужого вишлиста.</p>}
          {threads.length > 0 && <div className="threads">{threads.map(thread => <button className="thread" key={thread.id} disabled={busy} data-dir={thread.incoming ? "in" : "out"} onClick={() =>
            load(async () => setConversation(await request("threads/" + thread.id)))
          }><span className="dir" aria-hidden="true">{thread.incoming ? "←" : "→"}</span><strong>{thread.name}</strong><small>{thread.incoming ? "Входящие" : "Отправленные"}</small></button>)}</div>}
        </> : <>
          <div className="row">
            <button className="quiet back" disabled={busy} onClick={() => navigate("mail")}>← К письмам</button>
            <button className="quiet" disabled={busy} onClick={() => load(async () => setConversation(await request("threads/" + conversation.thread.id)))}>Обновить</button>
          </div>
          <h1>{conversation.thread.incoming ? <Cipher text={conversation.thread.name} /> : conversation.thread.name}</h1>
          <div className="messages">{conversation.messages.map(message => <div key={message.id} className={message.mine ? "note mine" : "note"}>
            <small>{message.mine ? "Ты" : conversation.thread.name}</small><p>{message.body}</p>
          </div>)}</div>
          <Composer key={conversation.thread.id} label="Сообщение" action="Отправить" send={async (body, key) => {
            const path = "threads/" + conversation.thread.id;
            await request(path + "/messages", "POST", { body }, key);
            setConversation(await request(path));
          }} />
        </>}
      </section>}
      {!roomId && roster.canViewRooms && <RoomsOverview />}
    </main>
  </>;
}
