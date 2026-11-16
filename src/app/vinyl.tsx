"use client";

import { useEffect, useRef, useState } from "react";
import { Sprite, motionOn } from "./scene";
import "./horror.css";

const tracks = [
  { id: "jingle-bells", name: "Jingle Bells" },
  { id: "vsevse", name: "VseVse" },
  { id: "vsevse-second-christmas", name: "VseVse · Second Christmas" },
] as const;
const horrorSeenKey = "santa:horror:seen";
const horrorDuration = 7_000;
const switchWindow = 15_000;
const switchThreshold = 8;
const horrorChance = .08;
const trackSource = (index: number) => `/music/${tracks[index].id}.mp3`;

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const store = (key: string, value: string) => { try { (key.endsWith(":at") ? sessionStorage : localStorage).setItem(key, value); } catch { /* storage is optional */ } };
const recall = (key: string) => { try { return (key.endsWith(":at") ? sessionStorage : localStorage).getItem(key); } catch { return null; } };

/* A record in the corner. It never starts by itself on a first visit; once switched on it resumes after a reload. */
export function Vinyl() {
  const audio = useRef<HTMLAudioElement>(null);
  const horrorAudio = useRef<HTMLAudioElement>(null);
  const horrorDialog = useRef<HTMLDialogElement>(null);
  const horrorTimer = useRef<number | undefined>(undefined);
  const restorePlayback = useRef(false);
  const switchTimes = useRef<number[]>([]);
  const horrorSeen = useRef(false);
  const [track, setTrack] = useState(0);
  const pendingResume = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(0.6);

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

  useEffect(() => {
    const dialog = horrorDialog.current;
    const player = horrorAudio.current;
    const closeOnHide = () => { if (document.hidden && dialog?.open) dialog.close(); };
    document.addEventListener("visibilitychange", closeOnHide);
    return () => {
      document.removeEventListener("visibilitychange", closeOnHide);
      window.clearTimeout(horrorTimer.current);
      player?.pause();
    };
  }, []);

  function startHorror(resume: boolean) {
    const dialog = horrorDialog.current;
    const sound = horrorAudio.current;
    const player = audio.current;
    if (!dialog || !sound || !player || !motionOn() || horrorSeen.current) return false;
    try {
      if (sessionStorage.getItem(horrorSeenKey)) return false;
    } catch { /* fall back to the in-page flag */ }
    const now = performance.now();
    switchTimes.current = switchTimes.current.filter(time => now - time <= switchWindow);
    switchTimes.current.push(now);
    if (switchTimes.current.length < switchThreshold || Math.random() >= horrorChance) return false;

    horrorSeen.current = true;
    try { sessionStorage.setItem(horrorSeenKey, "1"); } catch { /* storage is optional */ }
    restorePlayback.current = resume;
    sound.volume = player.volume;
    sound.currentTime = 0;
    dialog.showModal();
    void sound.play().catch(() => undefined);
    horrorTimer.current = window.setTimeout(() => dialog.close(), horrorDuration);
    return true;
  }

  function finishHorror() {
    window.clearTimeout(horrorTimer.current);
    horrorAudio.current?.pause();
    const player = audio.current;
    const resume = restorePlayback.current;
    restorePlayback.current = false;
    if (resume && player) void player.play().catch(() => setPlaying(!player.paused));
  }

  function nextTrack() {
    const player = audio.current;
    if (!player || horrorDialog.current?.open) return;
    pendingResume.current?.();
    const resume = !player.paused;
    const next = (track + 1) % tracks.length;
    setTrack(next);
    setAt(0);
    setLength(0);
    store("santa:music:track", tracks[next].id);
    store("santa:music:at", "0");
    store("santa:music", resume ? "on" : "off");
    player.src = trackSource(next);
    if (!startHorror(resume) && resume) player.play().catch(() => setPlaying(!player.paused));
  }

  return <div className="vinyl" data-playing={playing || undefined}>
    <audio ref={audio} src={trackSource(0)} loop preload="none"
      onPlay={() => { setPlaying(true); store("santa:music", "on"); }}
      onPause={() => setPlaying(false)}
      onLoadedMetadata={event => setLength(event.currentTarget.duration)}
      onTimeUpdate={event => {
        const now = event.currentTarget.currentTime;
        if (Math.floor(now) === Math.floor(at)) return;
        setAt(now);
        store("santa:music:at", String(now));
      }} />
    <div className="now">
      <span className="bars" aria-hidden="true"><i /><i /><i /></span>
      <span className="track"><span aria-live="polite">{tracks[track].name}</span> <span className="time">{clock(at)}{length ? " / " + clock(length) : ""}</span></span>
      <label><span className="sr">Громкость</span><input type="range" min="0" max="1" step="0.05" value={volume} onChange={event => {
        const next = Number(event.target.value);
        setVolume(next);
        store("santa:music:volume", String(next));
        if (audio.current) audio.current.volume = next;
      }} /></label>
    </div>
    <button type="button" className="next-track" aria-label="Следующая песня" title="Следующая песня" onClick={nextTrack}>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true"><path d="M3 2.5v11L11 8zM12 2.5h2v11h-2z" /></svg>
    </button>
    <button type="button" className="disc" aria-pressed={playing} aria-label="Музыка" title={playing ? "Пауза" : "Включить музыку"} onClick={() => {
      const player = audio.current;
      if (!player) return;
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
    <dialog ref={horrorDialog} className="horror" aria-labelledby="horror-title" onClose={finishHorror}>
      <audio ref={horrorAudio} src="/music/vsevse-horror.mp3" preload="none" />
      <div className="horror-feed">
        <div className="horror-top"><strong>Канал 666</strong><span>Ночной эфир</span></div>
        <div className="horror-screen">
          <div className="horror-eye" aria-hidden="true" />
          <h2 id="horror-title" className="horror-title">Кто-то ещё слушает</h2>
        </div>
        <div className="horror-progress" aria-hidden="true" />
        <div className="horror-bottom">
          <span>VseVse · Horror</span>
          <button type="button" onClick={() => horrorDialog.current?.close()}>Выйти из эфира</button>
        </div>
      </div>
    </dialog>
  </div>;
}
