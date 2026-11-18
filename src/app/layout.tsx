import type { Metadata } from "next";
import { Caveat, Handjet, JetBrains_Mono } from "next/font/google";
import { Snow, StatusLine } from "./scene";
import { VinylLayout } from "./vinyl";
import "./style.css";
import "./rooms/rooms.css";
import "./horror.css";

const mono = JetBrains_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-mono" });
const display = Handjet({ subsets: ["latin", "cyrillic"], axes: ["ELGR", "ELSH"], variable: "--font-display" });
const hand = Caveat({ subsets: ["latin", "cyrillic"], variable: "--font-hand" });

export const metadata: Metadata = {
  title: "Тайный Санта",
  description: "Новогодняя почта для своей группы",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  icons: { apple: "/push-icon-192.png" },
};

// Set the stored theme before the page paints.
const restoreTheme = `try {
  if (JSON.parse(localStorage.getItem("santa:fx"))?.theme === "light") {
    document.documentElement.dataset.theme = "light";
  }
} catch {}`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru" suppressHydrationWarning className={`${mono.variable} ${display.variable} ${hand.variable}`}>
    <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
    <body>
      <Snow />
      <VinylLayout>
        {children}
        <StatusLine />
      </VinylLayout>
    </body>
  </html>;
}
