"use client";

import { useEffect, useRef, useState } from "react";
import { Sprite } from "./scene";

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
const store = (key: string, value: string) => { try { (key.endsWith(":at") ? sessionStorage : localStorage).setItem(key, value); } catch { /* storage is optional */ } };
const recall = (key: string) => { try { return (key.endsWith(":at") ? sessionStorage : localStorage).getItem(key); } catch { return null; } };

/* A record in the corner. It never starts by itself on a first visit; once switched on it resumes after a reload. */
export function Vinyl() {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const [length, setLength] = useState(0);
  const [volume, setVolume] = useState(0.6);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    const loud = Number(recall("santa:music:volume") ?? 0.6);
    player.volume = Number.isFinite(loud) ? Math.min(1, Math.max(0, loud)) : 0.6;
    setVolume(player.volume);
    if (recall("santa:music") !== "on") return;
    const from = Number(recall("santa:music:at"));
    const resume = () => {
      if (from > 0) player.currentTime = from;
      return player.play();
    };
    const gesture = () => { resume().catch(() => undefined); };
    const release = () => {
      removeEventListener("pointerdown", gesture);
      removeEventListener("keydown", gesture);
    };
    // Browsers refuse sound before the first tap or key press; wait for one instead of failing silently.
    resume().catch(() => {
      addEventListener("pointerdown", gesture, { once: true });
      addEventListener("keydown", gesture, { once: true });
    });
    return release;
  }, []);

  return <div className="vinyl" data-playing={playing || undefined}>
    <audio ref={audio} src="/music/jingle-bells.mp3" loop preload="none"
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
      <span className="track">jingle_bells.mp3 <span className="time">{clock(at)}{length ? " / " + clock(length) : ""}</span></span>
      <label><span className="sr">Громкость</span><input type="range" min="0" max="1" step="0.05" value={volume} onChange={event => {
        const next = Number(event.target.value);
        setVolume(next);
        store("santa:music:volume", String(next));
        if (audio.current) audio.current.volume = next;
      }} /></label>
    </div>
    <button type="button" className="disc" aria-pressed={playing} aria-label="Музыка" title={playing ? "Пауза" : "Включить музыку"} onClick={() => {
      const player = audio.current;
      if (!player) return;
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
