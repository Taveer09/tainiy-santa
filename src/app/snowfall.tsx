"use client";

import { useEffect, useRef } from "react";

const layers = [
  { name: "far", count: 35, depth: 0.25 },
  { name: "middle", count: 30, depth: 0.55 },
  { name: "near", count: 18, depth: 1 },
] as const;

export default function Snowfall() {
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    let frame = 0;
    let x = 0, y = 0;
    const update = () => {
      frame = 0;
      root.current?.style.setProperty("--pointer-x", `${x}px`);
      root.current?.style.setProperty("--pointer-y", `${y}px`);
    };
    const move = (event: PointerEvent) => {
      if (media.matches || event.pointerType === "touch") return;
      x = (event.clientX / window.innerWidth - .5) * 24;
      y = (event.clientY / window.innerHeight - .5) * 16;
      if (!frame) frame = requestAnimationFrame(update);
    };
    const reset = () => { x = 0; y = 0; if (!frame) frame = requestAnimationFrame(update); };
    const size = () => root.current?.style.setProperty("--scene-height", `${Math.max(document.documentElement.scrollHeight, window.innerHeight)}px`);
    const observer = new ResizeObserver(size);
    observer.observe(document.body);
    size();
    window.addEventListener("resize", size);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerout", reset);
    return () => { observer.disconnect(); window.removeEventListener("resize", size); window.removeEventListener("pointermove", move); window.removeEventListener("pointerout", reset); cancelAnimationFrame(frame); };
  }, []);
  return <div className="snow-scene" ref={root} aria-hidden="true">{layers.map(({ name, count, depth }) =>
    <div className={`snow-layer snow-${name}`} key={name} style={{ "--depth": depth } as React.CSSProperties}>
      {Array.from({ length: count }, (_, i) => <span key={i} style={{
        "--x": `${(i * 37 + depth * 17) % 100}%`, "--delay": `${-((i * 1.73) % 22)}s`,
        "--duration": `${(name === "far" ? 25 : name === "middle" ? 16 : 10) + (i % 5) * 1.5}s`,
        "--size": `${(name === "far" ? 1.8 : name === "middle" ? 3 : 5) + (i % 3)}px`,
        "--drift": `${(i % 2 ? 1 : -1) * (20 + i % 5 * 9)}px`,
      } as React.CSSProperties} />)}
    </div>)}</div>;
}
