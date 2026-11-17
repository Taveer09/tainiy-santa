"use client";

import { useEffect, useRef } from "react";
import { motionOn } from "./scene";

/* The man from 21st.dev's "Heximage" ASCII recipe (by MOby Moin), everywhere. */
const video = "/hex/heximage-person.mp4";
const poster = "/hex/heximage-person.webp";

export function HexPerson({ className }: { className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const player = ref.current;
    if (!player) return;
    const sync = () => {
      if (motionOn() && !document.hidden) void player.play().catch(() => undefined);
      else player.pause();
    };
    sync();
    const timer = setInterval(sync, 1500);
    document.addEventListener("visibilitychange", sync);
    return () => { clearInterval(timer); document.removeEventListener("visibilitychange", sync); };
  }, []);
  return <video ref={ref} className={"hexperson" + (className ? " " + className : "")} src={video} poster={poster}
    muted loop playsInline autoPlay preload="auto" aria-hidden="true" tabIndex={-1} />;
}

export function HexCrowd({ count = 12 }: { count?: number }) {
  return <div className="hex-crowd" aria-hidden="true">
    {Array.from({ length: count }, (_, index) => <HexPerson key={index} />)}
  </div>;
}
