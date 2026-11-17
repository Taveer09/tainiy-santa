import type { Metadata } from "next";
import { Caveat, Handjet, JetBrains_Mono } from "next/font/google";
import { Counter, FireTrail, Marquee } from "./cursed";
import { Helper, NeedyTab, Prize, SkullBurst } from "./cursed-extra";
import { HexImage, HexWallpaper } from "./heximage";
import { HexCrowd, HexPerson } from "./hexperson";
import { Snow, StatusLine } from "./scene";
import { Vinyl } from "./vinyl";
import "./style.css";
import "./rooms/rooms.css";
import "./horror.css";
import "./cursed.css";

const mono = JetBrains_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-mono" });
const display = Handjet({ subsets: ["latin", "cyrillic"], axes: ["ELGR", "ELSH"], variable: "--font-display" });
const hand = Caveat({ subsets: ["latin", "cyrillic"], variable: "--font-hand" });

export const metadata: Metadata = {
  title: "🔥 Тайный Сатана · НИШ 🔥",
  description: "Адская почта класса",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

// Set the stored theme before the page paints.
const restoreTheme = `try {
  if (JSON.parse(localStorage.getItem("santa:fx"))?.theme === "light") {
    document.documentElement.dataset.theme = "light";
  }
} catch {}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru" data-cursed="" suppressHydrationWarning className={`${mono.variable} ${display.variable} ${hand.variable}`}>
    <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
    <body>
      <Marquee />
      <div className="hex-sky" aria-hidden="true"><HexPerson className="hex-giant" /></div>
      <HexCrowd count={14} />
      <div className="hex-banner" aria-hidden="true"><HexImage source="ТАЙНЫЙ САТАНА" cols={72} rows={9} cell={9} dump /></div>
      <Snow />
      {children}
      <div className="hex-row" aria-hidden="true">
        <HexPerson />
        <HexImage source="💀" cols={20} rows={14} cell={10} dump />
        <HexPerson />
        <HexImage source="🔥" cols={20} rows={14} cell={10} />
        <HexPerson />
        <HexImage source="666" cols={30} rows={10} cell={12} />
        <HexPerson />
      </div>
      <HexCrowd count={14} />
      <div className="hex-float" aria-hidden="true"><HexPerson /></div>
      <div className="hex-float hex-float-2" aria-hidden="true"><HexPerson /></div>
      <div className="hex-float hex-float-3" aria-hidden="true"><HexImage source="👹" cols={18} rows={12} cell={8} /></div>
      <HexWallpaper />
      <Counter />
      <StatusLine />
      <Vinyl />
      <FireTrail />
      <Helper />
      <Prize />
      <NeedyTab />
      <SkullBurst />
    </body>
  </html>;
}
