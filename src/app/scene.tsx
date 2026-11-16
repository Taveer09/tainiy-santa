"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from "react";

/* Effects preference: snow, twinkling and motion can be switched off from the footer. */
const modes = ["wave", "chase", "steady"] as const;
type Mode = typeof modes[number];
type Settings = { fx: boolean; garland: Mode; theme: "dark" | "light" };
const modeLabels: Record<Mode, string> = { wave: "волна", chase: "бегущие огни", steady: "ровный свет" };
const defaults: Settings = { fx: true, garland: "wave", theme: "dark" };
const listeners = new Set<() => void>();
let settings: Settings | null = null;

function read(): Settings {
  if (settings) return settings;
  let saved: Partial<Settings> = {};
  try { saved = JSON.parse(localStorage.getItem("santa:fx") ?? "{}") ?? {}; } catch { /* no storage or broken value: fall back to defaults */ }
  return settings = {
    fx: typeof saved.fx === "boolean" ? saved.fx : !matchMedia("(prefers-reduced-motion: reduce)").matches,
    garland: modes.find(mode => mode === saved.garland) ?? "wave",
    theme: saved.theme === "light" ? "light" : "dark",
  };
}

function write(patch: Partial<Settings>) {
  settings = { ...read(), ...patch };
  try { localStorage.setItem("santa:fx", JSON.stringify(settings)); } catch { /* keep the choice for this visit only */ }
  listeners.forEach(listener => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export const motionOn = () => read().fx;

export function useSettings() {
  const value = useSyncExternalStore(subscribe, read, () => defaults);
  useEffect(() => {
    document.documentElement.dataset.fx = value.fx ? "on" : "off";
    document.documentElement.dataset.garland = value.garland;
    document.documentElement.dataset.theme = read().theme;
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
  const { fx, theme } = useSettings();
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const context = canvas?.getContext("2d");
    if (!canvas || !context) return;
    let disposed = false, frame = 0, last = 0, width = 0, height = 0, ratio = 1;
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
      draw(now, last ? Math.min(0.05, (now - last) / 1000) : 0);
      last = now;
      frame = requestAnimationFrame(tick);
    };
    const play = () => {
      cancelAnimationFrame(frame);
      last = 0;
      if (fx && !document.hidden) frame = requestAnimationFrame(tick);
      else draw(performance.now(), 0);
    };
    const resize = () => {
      const stretch = width ? canvas.clientWidth / width : 1;
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      ratio = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      const count = Math.round(Math.min(150, Math.max(40, width * height / 8500)));
      flakes = Array.from({ length: count }, (_, index) => flakes[index] ? { ...flakes[index], x: flakes[index].x * stretch } : spawn(true));
      build();
      play();
    };
    const move = (event: PointerEvent) => {
      if (event.pointerType !== "mouse") return;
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
    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      removeEventListener("resize", resize);
      removeEventListener("pointermove", move);
      document.documentElement.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", play);
    };
  }, [fx, theme]);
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

function Countdown() {
  const { fx } = useSettings();
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  if (now === null) return <span className="countdown" />;
  const exchange = Date.parse("2026-12-25T00:00:00+05:00");
  if (now >= exchange) return <span className="countdown">С праздником!</span>;
  const left = Math.ceil((exchange - now) / 1000);
  const two = (value: number) => String(value).padStart(2, "0");
  const hours = Math.floor(left % 86400 / 3600);
  return <span className="countdown" role="timer" aria-label="До 25 декабря по времени Орала">
    до 25 декабря {Math.floor(left / 86400)} д {fx ? `${two(hours)}:${two(Math.floor(left % 3600 / 60))}:${two(left % 60)}` : `${hours} ч`}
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

export function StatusLine() {
  const inRooms = usePathname().startsWith("/rooms");
  const { fx, garland, theme } = useSettings();
  useEffect(() => {
    if (greeted) return;
    greeted = true;
    console.info(greeting, "color: #f2c14e; font-family: monospace");
  }, []);
  return <footer className="statusline">
    <div className="knit" aria-hidden="true" />
    <div className="statusline-in">
      <button type="button" className="switch" aria-pressed={theme === "light"} onClick={() => write({ theme: theme === "light" ? "dark" : "light" })}>Светлая тема</button>
      <button type="button" className="switch" onClick={() => write({ fx: !fx })}>эффекты: {fx ? "вкл" : "выкл"}</button>
      <button type="button" className="switch" disabled={!fx} onClick={() => write({ garland: modes[(modes.indexOf(garland) + 1) % modes.length] })}>гирлянда: {modeLabels[garland]}</button>
      {!inRooms && <Countdown />}
    </div>
  </footer>;
}

/* Shared frame of the sign-in screens: garland, sign, ribbon and a short boot log that reports real state. */
export type BootLine = ["ok" | "wait" | "off" | "err", string];
export function Entrance({ state, children }: { state: BootLine; children: ReactNode }) {
  const { fx, garland } = useSettings();
  const log: BootLine[] = [fx ? ["ok", "снег идёт"] : ["off", "снег выключен"], fx ? ["ok", "гирлянда: " + modeLabels[garland]] : ["off", "гирлянда не мигает"], state];
  return <>
    <Garland />
    <main className="welcome">
      <AsciiTree />
      <h1 className="wordmark">Тайный Сатана</h1>
      <div className="ribbon" aria-hidden="true">
        <i />
        <svg viewBox="-36 -12 72 38" width="72" height="38">
          <path d="M0 0C-14-18-34-20-34-6-34 6-14 6 0 0ZM0 0C14-18 34-20 34-6 34 6 14 6 0 0ZM-3 2-16 23M3 2 16 23" />
          <rect x="-5" y="-5" width="10" height="10" />
        </svg>
        <i />
      </div>
      <ul className="boot" aria-hidden="true">{log.map(([kind, text], index) => <li key={index} data-kind={kind} style={{ "--i": index } as CSSProperties}>{text}</li>)}</ul>
      {children}
    </main>
  </>;
}
