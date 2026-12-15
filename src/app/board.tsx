"use client";

import { describeRequestError } from "../product/request-copy";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react";
import { postalFlight, postalTransition, signalPostalCue } from "./postal-motion";
import type { Classmate, Message, RoomSummary, Thread, Wishlist } from "../contracts";
import type { ExchangeView } from "../exchange-contracts";
import { DASHBOARD_COPY } from "../product/dashboard-copy";
import { RECENT_ROOM_KEY, type ProgressExchange, type RoomAction } from "../product/room-dashboard";
import { RoomDashboard, RoomHomeControls } from "./rooms/room-dashboard";
import dashboardStyles from "./rooms/room-dashboard.module.css";
import "./rooms/postal-writing.css";
import { api, RequestError } from "./request";
import { boardCopy } from "../product/board-copy";
import { POSTAL_WRITING_COPY } from "../product/postal-writing-copy";
import { ROOM_COPY } from "../product/room-copy";
import { ProductLanguage, useProductLocale } from "./locale";
import type { ProductLocale } from "../product/locale";
import { RoomCalendar } from "./rooms/room-calendar";
import { PendingRecovery, PersonalRecovery } from "./rooms/recovery";
import { InstalledInvitation, PushSettings } from "./push-settings";
import { RoomsOverview } from "./rooms/overview";
import { RoomManagement } from "./rooms/management";
import { AsciiTree, Cipher, Entrance, Garland, Sprite, look, useExchange } from "./scene";
import { useHorrorPreviewPermission } from "./vinyl";

const ProductPreview = dynamic(() => import("./market/product-preview").then(m => m.ProductPreview));
const MarketComparison = dynamic(() => import("./market/market-comparison").then(m => m.MarketComparison));
const GiftAssistant = dynamic(() => import("./gift/assistant"));
const ExchangePanel = dynamic(() => import("./rooms/exchange").then(m => m.ExchangePanel));

const locales = { ru: "ru-RU", kk: "kk-KZ", en: "en-GB" };
const dateLabel = (date: string, locale: ProductLocale) => new Intl.DateTimeFormat(locales[locale], { day: "numeric", month: "long", timeZone: "Asia/Oral" }).format(new Date(date));
const plural = (count: number, one: string, few: string, many: string) =>
  count % 10 === 1 && count % 100 !== 11 ? one : count % 10 >= 2 && count % 10 <= 4 && (count % 100 < 12 || count % 100 > 14) ? few : many;
type Roster = { me: { id: string; name: string }; members: Classmate[]; room?: RoomSummary; canPreviewHorror?: boolean; canViewRooms?: boolean };
type Pending = { pending: true; title: string } | { pending: true; recoveryPending: true; approvalCode: string };
type Screen = "class" | "wishlist" | "mail";

function focusBoard(id: string) {
  const destination = document.getElementById(id);
  destination?.focus();
  return Boolean(destination);
}

function forgetRecent(room: string) {
  try {
    if (localStorage.getItem(RECENT_ROOM_KEY) === room) localStorage.removeItem(RECENT_ROOM_KEY);
  } catch { /* Storage is optional. */ }
}

function Composer({ label, action, send }: { label: string; action: string; send: (body: string, key: string) => Promise<void> }) {
  const { locale } = useProductLocale();
  const copy = boardCopy(locale);
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);
  return <form className="composer" onSubmit={async event => {
    event.preventDefault();
    const origin = event.currentTarget.querySelector("button")?.getBoundingClientRect();
    setBusy(true);
    setError("");
    try {
      await send(body, key.current ??= crypto.randomUUID());
      signalPostalCue("send");
      if (origin) postalFlight(origin);
      key.current = null;
      setBody("");
    } catch (cause) {
      setError(describeRequestError(cause, locale));
    } finally { setBusy(false); }
  }}>
    <label>{label}<textarea required maxLength={500} value={body} disabled={busy} onChange={event => {
      key.current = null;
      setBody(event.target.value);
    }} /></label>
    {error && <p role="alert" className="error">{error}</p>}
    <div className="composer-foot">
      <span className="count" aria-hidden="true">{body.length}/500</span>
      <button className="primary" disabled={busy || !body.trim()}>{busy ? copy.sending : action}</button>
    </div>
  </form>;
}

function PostalWritingMotif() {
  return <svg className="postal-writing-motif" width="112" height="80" viewBox="0 0 56 40" aria-hidden="true" focusable="false" shapeRendering="crispEdges">
    <path fill="#e5c68c" d="M3 13h33v23H3z" />
    <path fill="#f9ebbf" d="M4 13h31L20 27z" />
    <path fill="none" stroke="currentColor" strokeWidth="2" d="M3 13h33v23H3zM3 14l16 13h2l15-13M4 35l10-10m12 0 9 10M42 25h11m-8 5h8m-11 5h11" />
    <path fill="#972b26" d="M17 23h6v2h2v6h-2v2h-6v-2h-2v-6h2z" />
    <path fill="#fff0cf" d="M19 25h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />
    <path fill="#b8883d" d="M34 3h2v3h3v2h-3v3h-2V8h-3V6h3zm11 7h2v2h2v2h-2v2h-2v-2h-2v-2h2z" />
  </svg>;
}

function WishlistEditor({ initial, onSave, onDirty, persist, preview }: { initial: Wishlist; onSave: (value: Wishlist) => void; onDirty: (dirty: boolean) => void; persist: (value: Wishlist) => Promise<Wishlist>; preview?: typeof api }) {
  const { locale } = useProductLocale();
  const copy = boardCopy(locale);
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [status, setStatus] = useState("");
  const [failed, setFailed] = useState(false);
  const [seals, setSeals] = useState(0);
  const [busy, setBusy] = useState(false);
  const focusNewIdea = useRef<string | null>(null);
  const stationery = POSTAL_WRITING_COPY[locale];
  const dirty = draft !== saved;
  const sealed = seals > 0 && !dirty && !failed;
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
      setStatus(copy.saved);
      setSeals(count => count + 1);
      signalPostalCue("seal");
    } catch (cause) {
      setStatus(describeRequestError(cause, locale));
      setFailed(true);
    } finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      <div className="sheet editor postal-writing-paper">
        {sealed && <span className="stamp" key={seals} aria-hidden="true"><Sprite name="star" /></span>}
        <div className="postal-writing-ideas">
          <h2 className="postal-writing-rule">{stationery.letter}</h2>
          {!draft.items.length && <div className="postal-writing-empty">
            <PostalWritingMotif />
            <p className="blank">{copy.emptyEditor}</p>
          </div>}
          {draft.items.map((item, index) => <div className="idea" key={item.id}>
            <div className="row"><strong>{copy.idea} {index + 1}</strong><button type="button" className="quiet" onClick={() => {
              setDraft({ ...draft, items: draft.items.filter(other => other.id !== item.id) });
            }}>{copy.remove}</button></div>
            {([
              ["title", copy.title, 120],
              ["url", copy.url, 2048],
              ["note", copy.note, 300],
            ] as const).map(([field, label, limit]) => <label key={field}>{label}
              <input ref={field === "title" ? node => {
                if (node && focusNewIdea.current === item.id) {
                  focusNewIdea.current = null;
                  node.focus();
                }
              } : undefined} type={field === "url" ? "url" : "text"} required={field === "title"} maxLength={limit}
                value={item[field] ?? ""} onChange={event => {
                const value = event.target.value;
                setDraft({ ...draft, items: draft.items.map(other => other.id === item.id ? { ...other, [field]: value } : other) });
              }} />
            </label>)}
            {preview && <ProductPreview url={item.url ?? ""} request={preview} locale={locale} canApply={!item.title.trim()} onApply={product => {
              if (!product.title) return;
              setDraft(current => ({
                ...current,
                items: current.items.map(candidate =>
                  candidate.id === item.id && candidate.url === item.url && !candidate.title.trim()
                    ? { ...candidate, title: product.title!.slice(0, 120) }
                    : candidate),
              }));
            }} />}
          </div>)}
          <div className="row add">
            <button type="button" disabled={draft.items.length >= 12} onClick={() => {
              const id = crypto.randomUUID();
              focusNewIdea.current = id;
              setDraft({ ...draft, items: [...draft.items, { id, title: "" }] });
            }}>{copy.addIdea}</button>
            <span className="count" aria-hidden="true">{draft.items.length}/12</span>
          </div>
        </div>
        <div className="postal-writing-notes">
          <h2 className="postal-writing-rule">{stationery.notes}</h2>
          <label>{copy.avoid}<textarea maxLength={500} value={draft.avoid} onChange={event => setDraft({ ...draft, avoid: event.target.value })} /></label>
          <label className="check"><input type="checkbox" checked={draft.surprise} onChange={event => setDraft({ ...draft, surprise: event.target.checked })} /> {copy.surprise}</label>
        </div>
      </div>
      <div className="save postal-writing-dispatch" data-stage={failed ? "error" : dirty ? "unsaved" : sealed ? "saved" : undefined}>
        <button className="primary">{busy ? copy.saving : copy.save}</button>
        <p role="status" data-kind={failed ? "err" : dirty ? "wait" : "ok"}>{failed ? status : dirty ? copy.unsaved : status}</p>
      </div>
    </fieldset>
  </form>;
}

/* The envelopes swing onto the string once per visit; coming back from a letter shows them at rest. */
let hung = false;
const delays = [0, 50, 95, 135, 170, 200, 225, 245, 260];
const recentWishlistWindow = 24 * 60 * 60 * 1000;

function Envelopes({ roster, busy, opening, named, target, open }: { roster: Roster; busy: boolean; opening: string | null; named: string | null; target?: string; open: (member: Classmate) => void }) {
  const { locale } = useProductLocale();
  const copy = boardCopy(locale);
  const [intro] = useState(() => !hung);
  useEffect(() => { hung = true; }, []);
  const now = Date.now();
  const seen = useRef(new Set(roster.members.map(member => member.id)));
  useEffect(() => { roster.members.forEach(member => seen.current.add(member.id)); }, [roster.members]);
  return <div className={intro ? "envelopes intro" : "envelopes"}>{roster.members.map((member, index) => {
    const { tone, emblem, tilt } = look(member.id);
    const age = member.updated ? now - Date.parse(member.updated) : Infinity;
    const recent = age >= 0 && age < recentWishlistWindow;
    return <button className="envelope" key={member.id} disabled={busy} data-tone={tone} data-state={member.updated ? "sealed" : "empty"}
      data-opening={opening === member.id || undefined} data-recent={recent || undefined}
      data-postal-new={!seen.current.has(member.id) || undefined} onClick={() => open(member)}
      style={{ "--tilt": tilt + "deg", "--delay": delays[Math.min(index, delays.length - 1)] + "ms" } as CSSProperties}>
      <span className="cord" aria-hidden="true">
        <svg viewBox="0 0 100 24" preserveAspectRatio="none"><path d="M0 2Q50 30 100 2" /></svg>
        <b className={"bulb k" + index * 2 % 4} /><b className={"bulb k" + (index * 2 + 1) % 4} />
      </span>
      <span className="hang">
        <span className="pin" aria-hidden="true" />
        <span className="env" style={named === member.id ? { viewTransitionName: "letter" } : undefined}>
          <span className="flap" aria-hidden="true" />
          <span className="postal-paper-edge" aria-hidden="true" />
          {member.updated && <span className="seal" aria-hidden="true"><Sprite name={emblem} /></span>}
          <strong>{member.name}</strong>
          {member.id === roster.me.id && <span className="you"><span className="sr"> · </span>{copy.youLower}</span>}
          {member.id === target && <span className="you target"><span className="sr"> · </span>{copy.youGiveLower}</span>}
        </span>
        <small>{recent ? <span className="wishlist-updated">{copy.updatedWishlist}</span> :
          member.updated ? dateLabel(member.updated, locale) : copy.noWishes}</small>
      </span>
    </button>;
  })}</div>;
}

export function Board({ roomId, showRooms = false }: { roomId?: string; showRooms?: boolean }) {
  const { locale } = useProductLocale();
  const copy = boardCopy(locale);
  const guide = DASHBOARD_COPY[locale];
  const stationery = POSTAL_WRITING_COPY[locale];
  const request = useCallback<typeof api>((path, method, body, key) =>
    api(roomId ? `rooms/${roomId}/${path}` : path, method, body, key), [roomId]);
  const [roster, setRoster] = useState<Roster | null>(null);
  const [screen, setScreen] = useState<Screen>("class");
  const [focusId, setFocusId] = useState("");
  const currentMember = roster?.me.id;
  const [progress, setProgress] = useState<{ roomId: string; member: string; view: ProgressExchange }>();
  const rememberProgress = useCallback((view: ExchangeView | undefined) => {
    if (!roomId || !currentMember) return;
    if (!view) {
      setProgress(previous => previous?.roomId === roomId && previous.member === currentMember ? undefined : previous);
      return;
    }
    setProgress({ roomId, member: currentMember, view: {
      sent: view.recipient.status, incoming: view.santa.status, ready: view.ready,
      revealed: Boolean(view.reveal), totals: view.totals,
    } });
  }, [roomId, currentMember]);
  const [profile, setProfile] = useState<(Wishlist & Classmate) | null>(null);
  useEffect(() => {
    if (focusId && focusBoard(focusId)) setFocusId("");
  }, [focusId, screen, profile]);
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [conversation, setConversation] = useState<{ thread: Thread; messages: Message[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [initial, setInitial] = useState(true);
  const [error, setError] = useState("");
  const [guest, setGuest] = useState(false);
  const [pending, setPending] = useState("");
  const [pendingDevice, setPendingDevice] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [managementRefresh, setManagementRefresh] = useState(0);
  const refreshRoster = useCallback(() => setRefresh(value => value + 1), []);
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
    ? exchangeDate ? { at: new Date(exchangeDate + "T00:00:00").getTime(), label: copy.countdown, spoken: copy.countdownSpoken } : null
    : { at: Date.parse("2026-12-25T00:00:00+05:00"), label: copy.countdown, spoken: copy.classCountdown });

  const privateAssignment = roster?.room?.drawn && roster.room.recipient
    ? roster.room.id + ":" + roster.me.id : null;
  const [sortedLetter, setSortedLetter] = useState<string | null>(null);
  const celebrated = useRef<string | null>(null);
  useEffect(() => {
    if (!privateAssignment || celebrated.current === privateAssignment) return;
    celebrated.current = privateAssignment;
    const marker = "santa:sorted:" + privateAssignment;
    try {
      if (sessionStorage.getItem(marker)) return;
      sessionStorage.setItem(marker, "1");
    } catch { /* storage optional */ }
    setSortedLetter(privateAssignment);
    signalPostalCue("bell");
  }, [privateAssignment]);

  const roomTitle = roster?.room?.title;
  useEffect(() => {
    if (!roomTitle) return;
    const previous = document.title;
    document.title = roomTitle + " · " + copy.brand;
    return () => { document.title = previous; };
  }, [roomTitle, copy.brand]);

  /* The wishlist draft lives only in its form, so leaving it with unsaved edits asks first. */
  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (unsaved.current) event.preventDefault(); };
    addEventListener("beforeunload", warn);
    return () => removeEventListener("beforeunload", warn);
  }, []);
  const mayLeave = () => {
    if (unsaved.current && !confirm(copy.confirmLeave)) return false;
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
          setRoster(null);
          if ("recoveryPending" in result) {
            setPending("");
            setPendingDevice(result.approvalCode);
          } else {
            setPendingDevice("");
            setPending(result.title);
            retry = window.setTimeout(read, 4000);
          }
        } else {
          setPending("");
          setPendingDevice("");
          setRoster(result);
          if (roomId && result.room?.id === roomId) {
            try { localStorage.setItem(RECENT_ROOM_KEY, roomId); } catch { /* Storage is optional. */ }
          }
        }
      } catch (cause) {
        if (cancelled) return;
        setPending("");
        setPendingDevice("");
        if (roomId && cause instanceof RequestError && [401, 403, 410].includes(cause.status)) {
          setRoster(null);
          setProgress(undefined);
          forgetRecent(roomId);
        }
        if (cause instanceof RequestError && cause.status === 401) setGuest(true);
        else setError(describeRequestError(cause, locale));
      } finally {
        if (!cancelled) setInitial(false);
      }
    }
    void read();
    return () => { cancelled = true; window.clearTimeout(retry); };
  }, [request, refresh, roomId, locale]);

  const load = useCallback(async (task: () => Promise<void>) => {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (cause) {
      if (cause instanceof RequestError && (cause.status === 401 || (roomId && cause.status === 410))) setRoster(null);
      setError(describeRequestError(cause, locale));
    } finally { setBusy(false); }
  }, [roomId, locale]);

  const navigate = useCallback(async (next: Screen, nextFocus?: string) => {
    if (unsaved.current && !confirm(copy.confirmLeave)) return;
    unsaved.current = false;
    await load(async () => {
      if (next === "wishlist") setWishlist(await request<Wishlist>("me/wishlist"));
      if (next === "mail") setThreads(await request<Thread[]>("threads"));
      postalTransition(() => {
        setScreen(next);
        setProfile(null);
        setConversation(null);
        if (nextFocus) setFocusId(nextFocus);
      }, "counter");
    });
  }, [load, request, copy.confirmLeave]);

  /* Mail and the room follow along by themselves while the tab is open; the refresh buttons stay as a fallback. */
  const live = useRef({ screen, thread: conversation?.thread.id, last: conversation?.messages.at(-1)?.id, busy });
  useEffect(() => { live.current = { screen, thread: conversation?.thread.id, last: conversation?.messages.at(-1)?.id, busy }; });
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
          if (live.current.thread === thread) {
            const last = next.messages.at(-1);
            if (last && !last.mine && last.id !== live.current.last) {
              live.current.last = last.id;
              signalPostalCue("receive");
            }
            setConversation(next);
          }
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
    <a href="/rooms">{copy.rooms}</a>
    <h1>{pending || copy.brand}</h1>
    {initial && <p role="status">{copy.openingRoom}</p>}
    {pending && <p role="status">{copy.pending}</p>}
    {pendingDevice && <PendingRecovery roomId={roomId} code={pendingDevice} locale={locale} onReady={() => location.reload()} />}
    {guest && <p>{copy.guest}</p>}
    {error && <div role="alert">
      <p className="error">{error}</p>
      <button type="button" onClick={() => { setInitial(true); setError(""); setRefresh(value => value + 1); }}>{copy.retry}</button>
    </div>}
  </main>;

  if (!roster) {
    // The main actions are usable immediately; the legacy class lookup never blocks them.
    return <Entrance lede={guide.purpose} log={[]}>
      <RoomHomeControls showRooms={showRooms} locale={locale} />
      {initial && !showRooms && <p role="status" className="hint">{copy.openingMail}</p>}
      {!showRooms && !initial && <p className="hint">{copy.inviteNeeded}</p>}
      {error && <p role="alert" className="error">{error} <button onClick={() => location.reload()}>{copy.refresh}</button></p>}
      {guest && <InstalledInvitation />}
    </Entrance>;
  }

  const room = roster.room;
  const filled = roster.members.filter(member => member.updated).length;
  const mine = roster.members.find(member => member.id === roster.me.id);
  const recipient = room?.recipient ? roster.members.find(member => member.id === room.recipient?.id) ?? { ...room.recipient, updated: null } : null;
  const style = profile && look(profile.id);
  const openLetter = (member: Classmate, moveFocus = false) => {
    if (member.id === roster.me.id) return void navigate("wishlist");
    setNamed(member.id);
    setOpening(member.id);
    void load(async () => {
      try {
        const letter = await request<Wishlist & Classmate>("class/" + member.id);
        signalPostalCue("open");
        postalTransition(() => {
          setProfile(letter);
          if (moveFocus) setFocusId("room-letter-title");
        }, "letter");
      } finally { setOpening(null); }
    });
  };

  const nextAction = (action: RoomAction) => {
    if (action === "wishlist") return void navigate("wishlist", "my-wishlist-title");
    if (action === "letter" && recipient) return openLetter(recipient, true);
    if (action === "invite" || action === "prepare") return void focusBoard("room-organizer");
    if (action === "letters") return void focusBoard("room-envelope-heading");
    focusBoard("room-exchange");
  };

  const isRoomBoard = room && screen === "class" && !profile;
  const RoomTitle = isRoomBoard ? "h1" : "div";
  const LetterHeading = room ? "h2" : "h1";
  const splitDesk = isRoomBoard && room.host && !room.drawn;

  const letterBoard = screen === "class" && !profile && <>
    <section className="masthead">
      <div>
        <LetterHeading id="room-envelope-heading" tabIndex={-1} className={dashboardStyles.jump}><span className="chevron" aria-hidden="true">&gt;</span>{copy.letters}<span className="caret" aria-hidden="true" /></LetterHeading>
        <p>{room ? copy.openParticipant : copy.openClassmate}</p>
        <p className="tally">{roster.members.length} {locale === "ru" ? plural(roster.members.length, copy.envelopes, copy.envelopesFew, copy.envelopesMany) : roster.members.length === 1 ? copy.envelopes : copy.envelopesMany} · {filled} {copy.withWishes}</p>
        {mine && !mine.updated && <p className="nudge">{copy.nudge}{" "}
          <button type="button" className="link" disabled={busy} onClick={() => navigate("wishlist")}>{copy.fillWishlist}</button></p>}
      </div>
      <AsciiTree />
    </section>
    <Envelopes roster={roster} busy={busy} opening={opening} named={named} target={recipient?.id} open={openLetter} />
  </>;

  return <>
    {room && <Garland />}
    <header className={room ? "bar " + dashboardStyles.mast : "bar"}><div className="bar-in">
      {room ? <div className={dashboardStyles.title}>
        <span className={dashboardStyles.role}><Sprite name="flake" />{copy.brand} / {room.host ? ROOM_COPY[locale].hostLabel : ROOM_COPY[locale].memberLabel}</span>
        <RoomTitle className="brand" data-busy={busy || undefined}>{room.title}</RoomTitle>
      </div> : <div className="brand" data-busy={busy || undefined}><Sprite name="flake" /> {copy.brand}</div>}
      <button className="quiet" disabled={busy} onClick={() => mayLeave() && load(async () => {
        await request("session", "DELETE");
        if (room) {
          forgetRecent(room.id);
          try { sessionStorage.removeItem("santa:room-recovery:" + room.id); } catch { /* optional */ }
        }
        location.replace(room ? "/rooms" : "/join");
      })}>{copy.logout} · {roster.me.name}</button>
    </div></header>
    <main className={room ? "shell " + dashboardStyles.room : "shell"} data-postal-board="">
      <nav aria-label={copy.sections} className="tabs" style={{ flexWrap: "wrap" }}>
        {([["class", room ? copy.room : copy.class], ["wishlist", copy.myWishlist], ["mail", copy.mail]] as const).map(([id, label]) =>
          <button key={id} aria-current={screen === id ? "page" : undefined} disabled={busy} onClick={() => navigate(id)}><span aria-hidden="true">~/</span>{label}</button>
        )}
        <ProductLanguage />
      </nav>
      {!room && <Garland />}
      {room && <aside className="room-meta" aria-label={copy.roomInfo}>
        <a href="/rooms">{copy.rooms}</a>
        {room.exchangeDate && (screen !== "class" || profile) && <span>{copy.exchange} {new Intl.DateTimeFormat(locales[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(room.exchangeDate))}</span>}
        {room.budget && !isRoomBoard && <span>{copy.budget} {room.budget}</span>}
        <RoomCalendar room={room} />
        <button type="button" className="quiet" onClick={() => {
          refreshRoster();
          if (room.host) setManagementRefresh(value => value + 1);
        }}>{copy.refreshRoom}</button>
      </aside>}
      {room && isRoomBoard && <RoomDashboard room={room} members={roster.members} me={roster.me.id}
        exchange={progress?.roomId === roomId && progress?.member === roster.me.id ? progress.view : undefined}
        locale={locale} busy={busy} onNext={nextAction} />}
      {error && <p role="alert" className="error">{error}</p>}
      {room?.host && <div data-sorting-desk={splitDesk || undefined} id="room-organizer" tabIndex={-1} className={dashboardStyles.jump}><RoomManagement key={room.id + ":" + roster.me.id} room={room} refresh={managementRefresh} onChange={() => {
        setScreen("class"); setProfile(null); setConversation(null);
        refreshRoster();
      }} onMembers={refreshRoster} onClose={() => {
        forgetRecent(room.id);
        location.replace("/rooms");
      }} /></div>}
      {room && <PersonalRecovery key={room.id + ":" + roster.me.id} roomId={room.id} locale={locale} host={room.host} />}
      {screen === "class" && !profile && <>
        {recipient && <section className="sheet recipient" aria-label={copy.recipient} data-postal-draw={sortedLetter === privateAssignment && privateAssignment !== null || undefined}>
          <span aria-hidden="true" className="postal-sorting"><i/><i/><i/></span>
          <p className="recipient-name">{copy.youGive} <strong>{recipient.name}</strong></p>
          <p className="meta">{recipient.updated
            ? copy.recipientHint.replace("{name}", () => recipient.name)
            : copy.emptyHint}</p>
          <button type="button" className="primary" disabled={busy} onClick={() => openLetter(recipient)}>{copy.openLetter}</button>
        </section>}
        {room?.drawn && recipient && <div id="room-exchange" tabIndex={-1} className={dashboardStyles.jump}>
          <ExchangePanel key={room.id + ":" + roster.me.id} room={room} me={roster.me} members={roster.members} onViewChange={rememberProgress} />
        </div>}
        {room ? <div className={dashboardStyles.letters} data-sorting-desk={splitDesk || undefined}>{letterBoard}</div> : letterBoard}
      </>}
      {screen === "class" && profile && style && <section className="detail reading postal-writing postal-writing--letter" data-postal-reading="">
        <button className="quiet back" onClick={() => { signalPostalCue("paper"); postalTransition(() => setProfile(null), "letter"); }}>{copy.backEnvelopes}</button>
        <article className="sheet letter postal-writing-paper" data-tone={style.tone}>
          <header className="postal-reading-head">
            <div>
              <p className="postal-writing-rule">{stationery.letter}</p>
              <h1 id="room-letter-title" tabIndex={-1} className={dashboardStyles.jump}>{profile.name}</h1>
              <p className="meta">{profile.updated ? copy.updated + " " + dateLabel(profile.updated, locale) : copy.emptyWishlist}</p>
            </div>
            <span className="postmark" aria-hidden="true"><Sprite name={style.emblem} /></span>
          </header>
          {profile.items.length > 0 && <ul className="wishes">{profile.items.map(item => <li key={item.id}>
            <Sprite name="star" className="tick" />
            <strong>{item.title}</strong>
            {item.note && <p>{item.note}</p>}
            {item.url && <a href={item.url} target="_blank" rel="noreferrer">{copy.openLink}</a>}
          </li>)}</ul>}
          {profile.surprise && <p className="rubber">{copy.surprisePeriod}</p>}
          {profile.avoid && <div className="avoid"><strong>{copy.avoid}</strong><p>{profile.avoid}</p></div>}
        </article>
        {room?.recipient?.id === profile.id && <>
          <GiftAssistant key={room.id + ":" + profile.id} roomId={room.id} locale={locale} />
          <MarketComparison request={request} locale={locale} />
        </>}
        <div className="ask">
          <Composer key={profile.id} label={copy.anonQuestion} action={copy.sendQuestion} send={async (body, key) => {
            await request("threads", "POST", { recipientId: profile.id, body }, key);
            await navigate("mail");
          }} />
          <p className="hint">{copy.anonHint}</p>
        </div>
      </section>}
      {screen === "wishlist" && wishlist && <section className="detail postal-writing">
        <h1 id="my-wishlist-title" tabIndex={-1} className={dashboardStyles.jump}>{copy.myWishlist}</h1>
        <WishlistEditor initial={wishlist} preview={room ? request : undefined} onDirty={markUnsaved} persist={draft => request<Wishlist>("me/wishlist", "PUT", draft)} onSave={saved => {
          setWishlist(saved);
          setRoster(current => current && {
            ...current, members: current.members.map(member => member.id === current.me.id ? { ...member, updated: saved.updated ?? null } : member),
          });
        }} />
      </section>}
      {screen === "mail" && <section className="detail postal-writing postal-writing--mail">
        {!conversation ? <>
          <div className="row head"><h1>{copy.mail}</h1><button className="quiet" disabled={busy} onClick={() => navigate("mail")}>{copy.refresh}</button></div>
          {room && <aside className="composer">
            <h2>{guide.generalMailTitle}</h2>
            <p className="hint">{room.drawing ? guide.generalMail : guide.inPersonMail}</p>
            {room.drawn && recipient && <button type="button" className="quiet" disabled={busy}
              onClick={() => navigate("class", "room-exchange")}>{guide.goToExchange}</button>}
          </aside>}
          <PushSettings request={request} />
          {!threads.length && <div className="postal-mail-empty">
            <PostalWritingMotif />
            <div>
              <h2>{stationery.mail}</h2>
              <p>{copy.emptyMail}</p>
              <button type="button" disabled={busy} onClick={() => navigate("class", "room-envelope-heading")}>{stationery.chooseEnvelope}</button>
            </div>
          </div>}
          {threads.length > 0 && <div className="threads">{threads.map(thread => <button className="thread" key={thread.id} disabled={busy} data-dir={thread.incoming ? "in" : "out"} onClick={() =>
            load(async () => setConversation(await request("threads/" + thread.id)))
          }><span className="dir" aria-hidden="true">{thread.incoming ? "←" : "→"}</span><strong>{thread.name}</strong><small>{thread.incoming ? copy.inbox : copy.sent}</small></button>)}</div>}
        </> : <>
          <div className="row">
            <button className="quiet back" disabled={busy} onClick={() => navigate("mail")}>{copy.backMail}</button>
            <button className="quiet" disabled={busy} onClick={() => load(async () => setConversation(await request("threads/" + conversation.thread.id)))}>{copy.refresh}</button>
          </div>
          <h1>{conversation.thread.incoming ? <Cipher text={conversation.thread.name} /> : conversation.thread.name}</h1>
          <div className="messages">{conversation.messages.map(message => <div key={message.id} className={message.mine ? "note mine" : "note"}>
            <small>{message.mine ? copy.you : conversation.thread.name}</small><p>{message.body}</p>
          </div>)}</div>
          <Composer key={conversation.thread.id} label={copy.message} action={copy.send} send={async (body, key) => {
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
