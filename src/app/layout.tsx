import type { Metadata } from "next";
import { Caveat, Handjet, JetBrains_Mono } from "next/font/google";
import { Counter, FireTrail, Marquee } from "./cursed";
import { Helper, NeedyTab, Prize, SkullBurst } from "./cursed-extra";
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
      <Snow />
      {children}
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
