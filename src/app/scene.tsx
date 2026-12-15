"use client";

import { useProductLocale } from "./locale";
import { SHELL_COPY } from "../product/shell-copy";
import { PostalHome } from "./postal-home";
import { PostalSoundSettings } from "./postal-sound";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/* Effects preference: snow, twinkling and motion can be switched off from the footer. */
const modes = ["wave", "chase", "steady"] as const;
type Mode = typeof modes[number];
type Settings = { fx: boolean; garland: Mode; theme: "dark" | "light"; motion: "auto" | "lite" | "full" };
const defaults: Settings = { fx: true, garland: "wave", theme: "dark", motion: "auto" };
const listeners = new Set<() => void>();
let settings: Settings | null = null;
/* Only what the person chose: an effects value derived from reduced motion must keep following the system. */
let chosen: Partial<Settings> = {};

function read(): Settings {
  if (settings) return settings;
  try {
    const saved: unknown = JSON.parse(localStorage.getItem("santa:fx") ?? "{}");
    if (saved && typeof saved === "object") chosen = saved as Partial<Settings>;
  } catch { /* no storage or broken value: fall back to defaults */ }
  return settings = {
    fx: typeof chosen.fx === "boolean" ? chosen.fx : !matchMedia("(prefers-reduced-motion: reduce)").matches,
    garland: modes.find(mode => mode === chosen.garland) ?? "wave",
    theme: chosen.theme === "light" ? "light" : "dark",
    motion: chosen.motion === "lite" || chosen.motion === "full" ? chosen.motion : "auto",
  };
}

function write(patch: Partial<Settings>) {
  settings = { ...read(), ...patch };
  chosen = { ...chosen, ...patch };
  try { localStorage.setItem("santa:fx", JSON.stringify(chosen)); } catch { /* keep the choice for this visit only */ }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const motionOn = () => read().fx && !matchMedia("(prefers-reduced-motion: reduce)").matches;
const weakDevice = () => matchMedia("(pointer: coarse)").matches || (navigator.hardwareConcurrency || 8) <= 4;
const liteOn = (motion: Settings["motion"]) => motion === "lite" || (motion === "auto" && weakDevice());

export function useSettings() {
  const value = useSyncExternalStore(subscribe, read, () => defaults);
  useEffect(() => {
    function apply() {
      document.documentElement.dataset.fx = motionOn() ? "on" : "off";
      document.documentElement.dataset.garland = value.garland;
      document.documentElement.dataset.theme = value.theme;
      document.documentElement.dataset.motion = liteOn(value.motion) ? "lite" : "full";
    }
    apply();
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const update = () => {
      const current = read();
      if (typeof chosen.fx !== "boolean" && current.fx !== !reduced.matches) {
        settings = { ...current, fx: !reduced.matches };
        listeners.forEach(listener => listener());
      }
      apply();
    };
    reduced.addEventListener("change", update);
    return () => reduced.removeEventListener("change", update);
  }, [value]);
  return value;
}

/* Pixel emblems: wax seals, the logo, list ticks. */
const pixels = {
  flake: ["#..#..#", ".#.#.#.", "..###..", "#######", "..###..", ".#.#.#.", "#..#..#"],
  tree: ["...#...", "..###..", "..###..", ".#####.", ".#####.", "#######", "...#..."],
  heart: [".##.##.", "#######", "#######", "#######", ".#####.", "..###..", "...#..."],
  star: ["...#...", "...#...", "#######", ".#####.", "..###..", ".##.##.", "#.....#"],
  gift: [".##.##.", "..###..", "#######", "#######", ".##.##.", ".##.##.", ".##.##."],
  ball: ["...#...", "..###..", ".#####.", "#######", "#######", ".#####.", "..###.."],
};
export type Emblem = keyof typeof pixels;
const emblems = Object.keys(pixels) as Emblem[];
const outlines = Object.fromEntries(emblems.map(name => [name, pixels[name].flatMap((row, y) => [...row].map((cell, x) => cell === "#" ? `M${x} ${y}h1v1h-1z` : "")).join("")])) as Record<Emblem, string>;

export function Sprite({ name, className }: { name: Emblem; className?: string }) {
  return <svg className={className} viewBox="0 0 7 7" aria-hidden="true" shapeRendering="crispEdges"><path d={outlines[name]} fill="currentColor" /></svg>;
}

/* Every participant keeps the same envelope colour, seal and tilt on every device. */
const tones = ["ruby", "fir", "navy", "kraft", "cream", "mandarin"] as const;
export function look(id: string) {
  let hash = 2166136261;
  for (let index = 0; index < id.length; index++) hash = Math.imul(hash ^ id.charCodeAt(index), 16777619);
  hash >>>= 0;
  return { tone: tones[hash % tones.length], emblem: emblems[(hash >>> 8) % emblems.length], tilt: ((hash >>> 16) % 7 - 3) * 0.45 };
}

/* Snow drawn with terminal glyphs. Three depth layers, a slow gust, and the mouse pushes flakes aside. */
const glyphs = ["*", "·", "+", ".", "*", "·"];
const layers = [
  { size: 10, speed: 13, sway: 5, depth: 0.4, alpha: 0.3 },
  { size: 14, speed: 23, sway: 9, depth: 0.7, alpha: 0.45 },
  { size: 19, speed: 36, sway: 14, depth: 1, alpha: 0.6 },
];
type Flake = { x: number; y: number; layer: number; glyph: number; phase: number; rate: number };

export function Snow() {
  const { fx, theme, motion } = useSettings();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let disposed = false, frame = 0, last = 0, width = 0, height = 0, ratio = 1, slow = 0;
    const lite = liteOn(motion);
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let flakes: Flake[] = [];
    let sprites: HTMLCanvasElement[][] = [];
    const pointer = { x: -9999, y: -9999 };

    const spawn = (anywhere: boolean): Flake => {
      const pick = Math.random();
      return {
        x: Math.random() * width, y: anywhere ? Math.random() * height : -16,
        layer: pick < 0.5 ? 0 : pick < 0.82 ? 1 : 2, glyph: Math.floor(Math.random() * glyphs.length),
        phase: Math.random() * 6.283, rate: 0.6 + Math.random() * 0.8,
      };
    };
    const snowColor = theme === "light" ? "117, 137, 151" : "241, 233, 218";
    const build = () => {
      const family = getComputedStyle(document.body).fontFamily;
      sprites = layers.map(layer => glyphs.map(glyph => {
        const sprite = document.createElement("canvas");
        sprite.width = sprite.height = Math.ceil(layer.size * ratio * 1.6);
        const pen = sprite.getContext("2d");
        if (!pen) return sprite;
        pen.font = `${layer.size * ratio}px ${family}`;
        pen.textAlign = "center";
        pen.textBaseline = "middle";
        pen.fillStyle = `rgba(${snowColor}, ${layer.alpha})`;
        pen.fillText(glyph, sprite.width / 2, sprite.height / 2);
        return sprite;
      }));
    };
    const draw = (now: number, elapsed: number) => {
      context.clearRect(0, 0, canvas.width, canvas.height);
      const gust = Math.sin(now / 7000) * 9 + Math.sin(now / 2300) * 4;
      for (const flake of flakes) {
        const layer = layers[flake.layer];
        flake.y += layer.speed * flake.rate * elapsed;
        flake.x += (gust * layer.depth + Math.sin(now / 1000 * flake.rate + flake.phase) * layer.sway) * elapsed;
        const dx = flake.x - pointer.x, dy = flake.y - pointer.y, near = dx * dx + dy * dy;
        if (near < 8100) {
          const distance = Math.sqrt(near) || 1, push = (1 - distance / 90) * 160 * elapsed;
          flake.x += dx / distance * push;
          flake.y += dy / distance * push;
        }
        if (flake.y > height + 16) Object.assign(flake, spawn(false));
        if (flake.x < -16) flake.x += width + 32;
        else if (flake.x > width + 16) flake.x -= width + 32;
        const sprite = sprites[flake.layer]?.[flake.glyph];
        if (sprite) context.drawImage(sprite, Math.round(flake.x * ratio - sprite.width / 2), Math.round(flake.y * ratio - sprite.height / 2));
      }
    };
    const tick = (now: number) => {
      const elapsed = last ? now - last : 0;
      // Measure scheduler pressure on this device, not a fixed device class.
      if (!lite && elapsed > 0) {
        slow = elapsed > 25 ? slow + 1 : Math.max(0, slow - 1);
        if (slow >= 20 && flakes.length > 28) {
          flakes.length = Math.max(28, Math.floor(flakes.length * .72));
          slow = 0;
        }
      }
      if (!lite || elapsed >= 26 || !last) {
        draw(now, Math.min(0.05, elapsed / 1000));
        last = now;
      }
      frame = requestAnimationFrame(tick);
    };
    const play = () => {
      document.documentElement.toggleAttribute("data-postal-paused", document.hidden);
      cancelAnimationFrame(frame);
      last = 0;
      if (fx && !reduced.matches && !document.hidden) frame = requestAnimationFrame(tick);
      else draw(performance.now(), 0);
    };
    const resize = () => {
      const stretch = width ? canvas.clientWidth / width : 1;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      ratio = Math.min(devicePixelRatio || 1, lite ? 1 : 1.5);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const count = Math.round(Math.min(lite ? 38 : 112, Math.max(lite ? 16 : 30, width * height / (lite ? 17500 : 10000))));
      flakes = Array.from({ length: count }, (_, index) => flakes[index] ? { ...flakes[index], x: flakes[index].x * stretch } : spawn(true));
      build();
      play();
    };
    const move = (event: PointerEvent) => {
      if (lite || event.pointerType !== "mouse") return;
      pointer.x = event.clientX;
      pointer.y = event.clientY;
    };
    const leave = () => { pointer.x = pointer.y = -9999; };

    resize();
    document.fonts.ready.then(() => { if (!disposed) { build(); play(); } });
    addEventListener("resize", resize);
    addEventListener("pointermove", move);
    document.documentElement.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", play);
    reduced.addEventListener("change", play);
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", play);
      reduced.removeEventListener("change", play);
    };
  }, [fx, theme, motion]);
  return <canvas ref={ref} className="snow" aria-hidden="true" />;
}

export function Garland() {
  return <div className="garland" aria-hidden="true">{Array.from({ length: 40 }, (_, index) => <i key={index}><b className={"bulb k" + index % 4} /></i>)}</div>;
}

const fir = ["       *", "      /.\\", "     /o..\\", "    /..o..\\", "   /.o...o.\\", "  /...o.o...\\", " /o....o...o.\\", " '''''[_]'''''"];
export function AsciiTree() {
  let ornament = 0;
  return <pre className="tree" aria-hidden="true">{fir.map((line, row) => <span key={row}>{[...line].map((char, column) =>
    char === "*" ? <b key={column}>*</b> : char === "o" ? <i key={column} className={"orn k" + ornament++ % 4}>o</i> : char)}{"\n"}</span>)}</pre>;
}

/* "Decrypts" a name once: the real text stays available to assistive tech the whole time. */
const noise = "#%&$@*+=?/<>01";
export function Cipher({ text }: { text: string }) {
  const [shown, setShown] = useState(text);
  useEffect(() => {
    if (!motionOn()) return;
    const steps = 14;
    let step = 0;
    const scramble = () => setShown([...text].map((char, index) => char === " " || index < text.length * step / steps ? char : noise[Math.floor(Math.random() * noise.length)]).join(""));
    scramble();
    const timer = setInterval(() => {
      step++;
      scramble();
      if (step >= steps) clearInterval(timer);
    }, 45);
    return () => clearInterval(timer);
  }, [text]);
  return <><span className="sr">{text}</span><span aria-hidden="true">{shown}</span></>;
}

/* The footer counts down to the exchange of the board on screen; without one it counts to New Year. */
export type Exchange = { at: number; label: string; spoken: string };
let exchange: Exchange | null = null;
const exchangeListeners = new Set<() => void>();
const subscribeExchange = (listener: () => void) => { exchangeListeners.add(listener); return () => { exchangeListeners.delete(listener); }; };

export function useExchange(next: Exchange | null) {
  const at = next?.at, label = next?.label, spoken = next?.spoken;
  useEffect(() => {
    exchange = at === undefined || label === undefined || spoken === undefined ? null : { at, label, spoken };
    exchangeListeners.forEach(listener => listener());
    return () => {
      exchange = null;
      exchangeListeners.forEach(listener => listener());
    };
  }, [at, label, spoken]);
}

function Countdown() {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
  const { fx } = useSettings();
  const target = useSyncExternalStore(subscribeExchange, () => exchange, () => null);
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return <span className="countdown" />;
  const newYear = new Date(new Date(now).getFullYear() + 1, 0, 1).getTime();
  const { at, label, spoken } = target ?? { at: newYear, label: copy.newYear, spoken: copy.newYearSpoken };
  if (now >= at) return <span className="countdown">{copy.happy}</span>;
  const left = Math.ceil((at - now) / 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(left % 86400 / 3600);
  return <span className="countdown" role="timer" aria-label={spoken}>
    {label} {Math.floor(left / 86400)} {copy.day} {fx ? `${two(hours)}:${two(Math.floor(left % 3600 / 60))}:${two(left % 60)}` : `${hours} ${copy.hour}`}
  </span>;
}

/* A note for classmates who open the console. */
let greeted = false;
const greeting = `%c
       *
      /.\\
     /o..\\
    /..o..\\
   /.o...o.\\
  /...o.o...\\
 /o....o...o.\\
 '''''[_]'''''

 Тайный Санта. Списка пар тут нет: жеребьёвка проходит очно.
 Имя автора анонимного вопроса получателю не отправляется.`;

/* Switches read like terminal checkboxes: the box shows the state, the name stays the same. */
const box = (on: boolean) => <span className="box" aria-hidden="true">[{on ? "x" : " "}]</span>;

export function StatusLine() {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
  const inLobby = usePathname() === "/rooms";
  const { fx, garland, theme, motion } = useSettings();
  const levels = ["auto", "lite", "full"] as const;
  const motionLabel = locale === "ru" ? "Движение" : locale === "kk" ? "Қозғалыс" : "Motion";
  useEffect(() => {
    if (greeted) return;
    greeted = true;
    console.info(greeting, "color: #f2c14e; font-family: monospace");
  }, []);
  return <footer className="statusline">
    <div className="knit" aria-hidden="true" />
    <div className="statusline-in">
      <button type="button" className="switch" aria-pressed={theme === "light"} onClick={() => write({ theme: theme === "light" ? "dark" : "light" })}>{box(theme === "light")}{copy.lightTheme}</button>
      <button type="button" className="switch" aria-pressed={fx} onClick={() => write({ fx: !fx })}>{box(fx)}{copy.effects}</button>
      <button type="button" className="switch" disabled={!fx} onClick={() => write({ garland: modes[(modes.indexOf(garland) + 1) % modes.length] })}>{copy.garland}: {copy[garland]}</button>
      <button type="button" className="switch" data-motion-level={motion} disabled={!fx}
        onClick={() => write({ motion: levels[(levels.indexOf(motion) + 1) % levels.length] })}>
        {motionLabel}: {motion === "auto" ? locale === "en" ? "Auto" : "Авто" : motion === "lite" ? "Lite" : "Full"}
      </button>
      <PostalSoundSettings />
      {!inLobby && <Countdown />}
    </div>
  </footer>;
}

/* Shared frame of the sign-in screens: garland, sign, ribbon, a short line about the site and a boot log. */
export type BootLine = ["ok" | "wait" | "off" | "err" | "step", string];
export function Entrance({ log, lede, children }: { log: BootLine[]; lede?: ReactNode; children: ReactNode }) {
  const { locale } = useProductLocale();
  const copy = SHELL_COPY[locale];
  // Only the public landing has a lede without a boot log. Invitation
  // handoff and error screens retain their original compact terminal.
  if (lede && !log.length) return <>
    <Garland />
    <PostalHome locale={locale} lede={lede} flake={<Sprite name="flake" />} star={<Sprite name="star" />}>
      {children}
    </PostalHome>
  </>;
  return <>
    <Garland />
    <main className="welcome">
      <AsciiTree />
      <h1 className="wordmark">{copy.brand}</h1>
      <div className="ribbon" aria-hidden="true">
        <i />
        <svg viewBox="-36 -12 72 38" width="72" height="38">
          <path d="M0 0C-14-18-34-20-34-6-34 6-14 6 0 0ZM0 0C14-18 34-20 34-6 34 6 14 6 0 0ZM-3 2-16 23M3 2 16 23" />
          <rect x="-5" y="-5" width="10" height="10" />
        </svg>
        <i />
      </div>
      {lede && <p className="lede">{lede}</p>}
      {/* Steps are content and stay readable; status lines repeat the live region below, so they are hidden from assistive tech. */}
      <ol className="boot" aria-hidden={log.every(([kind]) => kind !== "step") || undefined}>
        {log.map(([kind, text], index) => <li key={kind + text} data-kind={kind} style={{ "--i": index } as CSSProperties}>{text}</li>)}
      </ol>
      {children}
    </main>
  </>;
}
