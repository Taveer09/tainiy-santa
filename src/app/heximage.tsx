"use client";

import { useEffect, useRef } from "react";
import { motionOn } from "./scene";

/* Heximage, hell edition: renders an emoji or a word as a live hex dump.
   Every cell shows the real brightness byte of the source image in hex, coloured by the source pixel.
   Bytes flicker, a scanline sweeps down, and the cursor corrupts everything it touches. */

type Cell = { byte: number; r: number; g: number; b: number; a: number };

function sample(source: string, cols: number, rows: number, aspect: number): Cell[] {
  const scale = 6;
  const canvas = document.createElement("canvas");
  canvas.width = cols * scale;
  canvas.height = Math.round(rows * scale * aspect);
  const pen = canvas.getContext("2d", { willReadFrequently: true });
  if (!pen) return [];
  const isWord = !/\p{Extended_Pictographic}/u.test(source);
  let size = canvas.height * (isWord ? .8 : .92);
  pen.font = `${isWord ? "900 " : ""}${size}px Impact, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  const width = pen.measureText(source).width;
  if (width > canvas.width * .96) {
    size *= canvas.width * .96 / width;
    pen.font = `${isWord ? "900 " : ""}${size}px Impact, "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
  }
  pen.textAlign = "center";
  pen.textBaseline = "middle";
  pen.fillStyle = "#ff2a1a";
  pen.fillText(source, canvas.width / 2, canvas.height / 2 + size * .04);
  const data = pen.getImageData(0, 0, canvas.width, canvas.height).data;
  const cells: Cell[] = [];
  const cellHeight = canvas.height / rows;
  for (let row = 0; row < rows; row++) for (let col = 0; col < cols; col++) {
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let y = Math.floor(row * cellHeight); y < Math.floor((row + 1) * cellHeight); y += 2) for (let x = col * scale; x < (col + 1) * scale; x += 2) {
      const index = (y * canvas.width + x) * 4;
      r += data[index]; g += data[index + 1]; b += data[index + 2]; a += data[index + 3]; n++;
    }
    a /= n * 255;
    const light = a ? (r + g + b) / (3 * n * 255) : 0;
    cells.push({ byte: Math.round(Math.min(1, light * a * 1.15) * 255), r: r / n, g: g / n, b: b / n, a });
  }
  return cells;
}

const hex = (value: number) => value.toString(16).toUpperCase().padStart(2, "0");

export function HexImage({ source, cols = 48, rows = 24, cell = 14, className, dump = false, glow = true }: {
  source: string; cols?: number; rows?: number; cell?: number; className?: string; dump?: boolean; glow?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const pen = canvas?.getContext("2d");
    if (!canvas || !pen) return;
    const charWidth = cell * .62;
    const gutter = dump ? 10 * charWidth : 0;
    const width = gutter + cols * charWidth * 3;
    const height = rows * cell;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    canvas.style.aspectRatio = `${width} / ${height}`;
    pen.scale(ratio, ratio);
    const cells = sample(source, cols, rows, (cell / (charWidth * 3)));
    const noise = new Uint8Array(cells.length);
    const pointer = { x: -1e4, y: -1e4 };
    let frame = 0, visible = true, last = 0;

    const draw = (now: number) => {
      pen.clearRect(0, 0, width, height);
      pen.font = `700 ${cell * .95}px "Courier New", Consolas, monospace`;
      pen.textBaseline = "top";
      const sweep = (now / 18) % (height + 80) - 40;
      for (let row = 0; row < rows; row++) {
        if (dump) {
          pen.fillStyle = "#ff00ea";
          pen.fillText(hex(row * cols >> 8) + hex(row * cols & 255) + "0:", 0, row * cell);
        }
        for (let col = 0; col < cols; col++) {
          const index = row * cols + col;
          const item = cells[index];
          const x = gutter + col * charWidth * 3, y = row * cell;
          const dx = x - pointer.x, dy = y - pointer.y;
          const near = Math.max(0, 1 - Math.sqrt(dx * dx + dy * dy) / 110);
          if (motionOn() && Math.random() < .015 + near * .5) noise[index] = Math.random() * 255;
          else if (Math.random() < .08) noise[index] = 0;
          const shown = noise[index] || item.byte;
          const scan = Math.max(0, 1 - Math.abs(y - sweep) / 30);
          if (item.a < .05) {
            pen.fillStyle = `rgba(120, 0, 20, ${.22 + scan * .5 + near * .6})`;
            pen.fillText(noise[index] ? hex(shown) : "00", x, y);
            continue;
          }
          const boost = 1 + scan * .8 + near;
          pen.fillStyle = near > .2 && Math.random() < .5 ? "#39ff14" :
            `rgb(${Math.min(255, item.r * boost + 40)}, ${Math.min(255, item.g * boost)}, ${Math.min(255, item.b * boost)})`;
          pen.globalAlpha = Math.min(1, .35 + item.a * .8 + scan);
          pen.fillText(hex(shown), x + (near ? (Math.random() - .5) * 6 * near : 0), y);
          pen.globalAlpha = 1;
        }
      }
    };
    const tick = (now: number) => {
      if (now - last > 66) { draw(now); last = now; }
      frame = requestAnimationFrame(tick);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (visible && motionOn() && !document.hidden) frame = requestAnimationFrame(tick);
      else draw(performance.now());
    };
    const observer = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; start(); });
    observer.observe(canvas);
    const move = (event: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      pointer.x = (event.clientX - box.left) * width / box.width;
      pointer.y = (event.clientY - box.top) * height / box.height;
    };
    const leave = () => { pointer.x = pointer.y = -1e4; };
    addEventListener("pointermove", move);
    document.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", start);
    document.fonts.ready.then(start);
    start();
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      removeEventListener("pointermove", move);
      document.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", start);
    };
  }, [source, cols, rows, cell, dump]);
  return <canvas ref={ref} className={"heximage" + (glow ? " heximage-glow" : "") + (className ? " " + className : "")} aria-hidden="true" />;
}

/* Static hex dumps, rendered once into images for surfaces that repeat them (envelopes, letters). */
export function HexWallpaper() {
  useEffect(() => {
    const paint = (source: string, cols: number, rows: number, cell: number) => {
      const charWidth = cell * .62;
      const canvas = document.createElement("canvas");
      canvas.width = cols * charWidth * 3;
      canvas.height = rows * cell;
      const pen = canvas.getContext("2d");
      if (!pen) return "";
      const cells = sample(source, cols, rows, cell / (charWidth * 3));
      pen.font = `700 ${cell * .95}px "Courier New", monospace`;
      pen.textBaseline = "top";
      cells.forEach((item, index) => {
        const x = index % cols * charWidth * 3, y = Math.floor(index / cols) * cell;
        pen.fillStyle = item.a < .05 ? "rgba(0,0,0,.25)" : `rgb(${item.r + 30}, ${item.g}, ${item.b})`;
        pen.fillText(hex(item.a < .05 ? 0 : item.byte), x, y);
      });
      return `url(${canvas.toDataURL()})`;
    };
    document.fonts.ready.then(() => {
      const root = document.documentElement.style;
      root.setProperty("--hex-skull", paint("💀", 22, 14, 9));
      root.setProperty("--hex-devil", paint("😈", 30, 18, 9));
      root.setProperty("--hex-666", paint("666", 40, 12, 9));
    });
  }, []);
  return null;
}
