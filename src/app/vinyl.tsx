"use client";

import { usePathname } from "next/navigation";
import { createContext, useContext, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { Sprite, motionOn } from "./scene";

const tracks = [
  { id: "jingle-bells", name: "Jingle Bells" },
  { id: "vsevse", name: "VseVse" },
  { id: "vsevse-second-christmas", name: "VseVse · Second Christmas" },
] as const;
const horrorSource = "/music/vsevse-horror.mp3?v=montage";
const horrorFrames = "/horror/contact-sheet.webp";
const horrorSeenKey = "santa:horror:seen:bass-vocal";
const horrorDuration = 5_500;
const switchWindow = 15_000;
const switchThreshold = 8;
const horrorChance = .20;
const automaticHorrorChance = .07;
const trackSource = (index: number) => `/music/${tracks[index].id}.mp3?v=trim`;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const horrorSeconds = new Intl.NumberFormat("ru", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const store = (key: string, value: string) => { try { (key.endsWith(":at") ? sessionStorage : localStorage).setItem(key, value); } catch { /* storage is optional */ } };
const recall = (key: string) => { try { return (key.endsWith(":at") ? sessionStorage : localStorage).getItem(key); } catch { return null; } };

const HorrorPreviewContext = createContext<(allowed: boolean) => void>(() => {});

export function VinylLayout({ children }: { children: ReactNode }) {
  const [canPreviewHorror, setCanPreviewHorror] = useState(false);
  return <HorrorPreviewContext.Provider value={setCanPreviewHorror}>
    {children}
    <Vinyl canPreviewHorror={canPreviewHorror} />
  </HorrorPreviewContext.Provider>;
}

export function useHorrorPreviewPermission(allowed: boolean) {
  const setAllowed = useContext(HorrorPreviewContext);
  useEffect(() => {
    setAllowed(allowed);
    return () => setAllowed(false);
  }, [allowed, setAllowed]);
}

/* A record in the corner. It never starts by itself on a first visit; once switched on it resumes after a reload. */
function Vinyl({ canPreviewHorror }: { canPreviewHorror: boolean }) {
  const isClass = usePathname() === "/";
  const audio = useRef<HTMLAudioElement>(null);
  const horrorSession = useRef<{ timer: number; resume: boolean; next: number; started: boolean; from: number } | null>(null);
  const [haunted, setHaunted] = useState(false);
  const [horrorLoading, setHorrorLoading] = useState(false);
  const [horrorError, setHorrorError] = useState("");
  const failedHorror = useRef<{ next: number } | null>(null);
  const [horrorAt, setHorrorAt] = useState(0);
  const switchTimes = useRef<number[]>([]);
  const horrorSeen = useRef(false);
  const automaticChecked = useRef(false);
  const resumeFrom = useRef<number | null>(null);
  const [track, setTrack] = useState(0);
  const pendingResume = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(0.6);

  useEffect(() => {
    const frames = new Image();
    frames.fetchPriority = "low";
    frames.src = horrorFrames;
  }, []);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    const savedTrack = Math.max(0, tracks.findIndex(item => item.id === recall("santa:music:track")));
    setTrack(savedTrack);
    if (savedTrack !== 0) player.src = trackSource(savedTrack);
    const loud = Number(recall("santa:music:volume") ?? 0.6);
    player.volume = Number.isFinite(loud) ? Math.min(1, Math.max(0, loud)) : 0.6;
    setVolume(player.volume);
    if (recall("santa:music") !== "on") return;
    const from = Number(recall("santa:music:at"));
    const resume = () => {
      if (from > 0) player.currentTime = from;
      return player.play();
    };
    let cancelled = false;
    const gesture = (event: Event) => {
      if (event.target instanceof Element && event.target.closest(".vinyl")) return;
      release();
      resume().catch(() => undefined);
    };
    const release = () => {
      cancelled = true;
      pendingResume.current = null;
      removeEventListener("pointerdown", gesture);
      removeEventListener("keydown", gesture);
    };
    pendingResume.current = release;
    // Browsers may require an interaction before restoring playback.
    resume().catch(() => {
      if (cancelled) return;
      addEventListener("pointerdown", gesture);
      addEventListener("keydown", gesture);
    });
    return release;
  }, []);

  function finishHorror() {
    const session = horrorSession.current;
    if (!session) return;

    horrorSession.current = null;
    window.clearTimeout(session.timer);
    delete document.documentElement.dataset.horror;
    setHaunted(false);
    setHorrorLoading(false);

    const player = audio.current;
    if (!player) return;
    player.pause();
    resumeFrom.current = session.from;
    player.src = trackSource(session.next);
    if (session.resume) void player.play().catch(() => setPlaying(!player.paused));
  }

  useEffect(() => {
    const player = audio.current;
    return () => {
      if (horrorSession.current) window.clearTimeout(horrorSession.current.timer);
      horrorSession.current = null;
      player?.pause();
      delete document.documentElement.dataset.horror;
    };
  }, []);

  function canPlayHorror() {
    if (!motionOn() || horrorSeen.current || horrorSession.current) return false;
    try {
      return !sessionStorage.getItem(horrorSeenKey);
    } catch { return true; }
  }

  useEffect(() => {
    const surprise = (event: Event) => {
      if (!event.isTrusted || automaticChecked.current || !canPlayHorror()) return;
      if (event instanceof KeyboardEvent && event.key !== "Enter" && event.key !== " ") return;
      if (event.target instanceof Element && event.target.closest(
        ".vinyl, .statusline, input, textarea, select, [contenteditable=true]"
      )) return;
      automaticChecked.current = true;
      if (Math.random() >= automaticHorrorChance) return;
      const player = audio.current;
      if (!player) return;
      pendingResume.current?.();
      playHorror(player, !player.paused, track, player.currentTime);
    };
    document.addEventListener("click", surprise);
    document.addEventListener("keydown", surprise);
    return () => {
      document.removeEventListener("click", surprise);
      document.removeEventListener("keydown", surprise);
    };
  }, [track]);

  function startHorror(player: HTMLAudioElement, resume: boolean, next: number) {
    if (!canPlayHorror()) return false;
    const now = performance.now();
    switchTimes.current = switchTimes.current.filter(time => now - time <= switchWindow);
    switchTimes.current.push(now);
    if (switchTimes.current.length < switchThreshold || Math.random() >= horrorChance) return false;

    playHorror(player, resume, next);
    return true;
  }

  function failHorror() {
    const session = horrorSession.current;
    if (!session) return;
    failedHorror.current = { next: session.next };
    setHorrorError("Не удалось включить Horror.");
    finishHorror();
  }

  function playHorror(player: HTMLAudioElement, resume: boolean, next: number, from = 0) {
    failedHorror.current = null;
    setHorrorError("");
    setHorrorLoading(true);
    setHorrorAt(0);
    horrorSession.current = {
      resume, next, started: false, from,
      timer: window.setTimeout(failHorror, 30_000),
    };
    // Safari grants playback per media element. Reuse the record's audio.
    player.src = horrorSource;
    player.load();
    const session = horrorSession.current;
    void player.play().catch(() => {
      if (horrorSession.current === session) failHorror();
    });
  }

  function horrorPlaying() {
    const session = horrorSession.current;
    if (!session || session.started) return;
    window.clearTimeout(session.timer);
    session.started = true;
    session.timer = window.setTimeout(finishHorror, horrorDuration);
    horrorSeen.current = true;
    try { sessionStorage.setItem(horrorSeenKey, "1"); } catch { /* storage is optional */ }
    document.documentElement.dataset.horror = "on";
    setHorrorLoading(false);
    setHaunted(true);
  }

  function nextTrack() {
    const player = audio.current;
    if (!player || horrorSession.current) return;
    pendingResume.current?.();
    const resume = !player.paused;
    const next = (track + 1) % tracks.length;
    setTrack(next);
    setAt(0);
    setLength(0);
    store("santa:music:track", tracks[next].id);
    store("santa:music:at", "0");
    store("santa:music", resume ? "on" : "off");
    if (startHorror(player, resume, next)) return;
    player.src = trackSource(next);
    if (resume) void player.play().catch(() => setPlaying(!player.paused));
  }

  const audible = haunted || playing;
  const locked = haunted || horrorLoading;
  return <div className="vinyl" data-playing={audible || undefined}>
    {haunted && <div className="horror-scene" aria-hidden="true" style={{
      "--horror-duration": `${horrorDuration}ms`,
      "--horror-frames": `url(${horrorFrames})`,
    } as CSSProperties}>
      <div className="horror-frame horror-impact" />
      <div className="horror-frame horror-forest" />
      <div className="horror-frame horror-masks" />
      <div className="horror-frame horror-figure" />
      <div className="horror-vignette" />
    </div>}
    <audio ref={audio} src={trackSource(0)} loop={!locked} preload="none"
      onPlaying={horrorPlaying}
      onError={() => { if (horrorSession.current) failHorror(); }}
      onPlay={() => { if (!horrorSession.current) { setPlaying(true); store("santa:music", "on"); } }}
      onPause={() => setPlaying(false)}
      onLoadedMetadata={event => {
        if (horrorSession.current) return;
        const player = event.currentTarget;
        setLength(player.duration);
        if (resumeFrom.current !== null) {
          player.currentTime = resumeFrom.current;
          resumeFrom.current = null;
        }
      }}
      onTimeUpdate={event => {
        const now = event.currentTarget.currentTime;
        if (horrorSession.current) {
          setHorrorAt(now);
          return;
        }
        if (Math.floor(now) === Math.floor(at)) return;
        setAt(now);
        store("santa:music:at", String(now));
      }} />
    <div className="now">
      <span className="bars" aria-hidden="true"><i /><i /><i /></span>
      <span className="track">
        <span aria-live="polite">{horrorLoading ? "Загружаем Horror…" : haunted ? "VseVse · Horror" : tracks[track].name}</span>{" "}
        <span className="time">{haunted ? `${horrorSeconds.format(horrorAt)} / ${horrorSeconds.format(horrorDuration / 1000)} с` : clock(at) + (length ? " / " + clock(length) : "")}</span>
      </span>
      <label><span className="sr">Громкость</span><input type="range" min="0" max="1" step="0.05" value={volume} onChange={event => {
        const next = Number(event.target.value);
        setVolume(next);
        store("santa:music:volume", String(next));
        if (audio.current) audio.current.volume = next;
      }} /></label>
    </div>
    {horrorError && <div className="music-error" role="alert">
      <span>{horrorError}</span>
      <button type="button" disabled={locked} onClick={() => {
        const retry = failedHorror.current;
        if (audio.current && retry) playHorror(audio.current, !audio.current.paused, retry.next);
      }}>Повторить звук</button>
    </div>}
    {isClass && canPreviewHorror && <button type="button" className="horror-preview" disabled={locked} onClick={() => {
      const player = audio.current;
      if (!player || horrorSession.current) return;
      pendingResume.current?.();
      playHorror(player, !player.paused, track, player.currentTime);
    }}>Тест пасхалки</button>}
    <button type="button" className="next-track" disabled={locked} aria-label="Следующая песня" title="Следующая песня" onClick={nextTrack}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 2.5v11L11 8zM12 2.5h2v11h-2z" /></svg>
    </button>
    <button type="button" className="disc" disabled={locked} aria-pressed={audible} aria-label="Музыка" title={audible ? "Пауза" : "Включить музыку"} onClick={() => {
      const player = audio.current;
      if (!player || horrorSession.current) return;
      pendingResume.current?.();
      if (player.paused) player.play().catch(() => undefined);
      else {
        player.pause();
        store("santa:music", "off");
      }
    }}>
      <span className="platter" aria-hidden="true"><span className="label"><Sprite name="flake" /></span></span>
      <span className="shine" aria-hidden="true" />
      <span className="arm" aria-hidden="true" />
      <svg className="glyph" viewBox="0 0 12 12" aria-hidden="true"><path className="play" d="M3 1.5v9l8-4.5z" /><path className="pause" d="M2.5 1.5h2.5v9h-2.5zM7 1.5h2.5v9h-2.5z" /></svg>
    </button>
  </div>;
}
