import type { Metadata, Viewport } from "next";
import { Caveat, Handjet, JetBrains_Mono } from "next/font/google";
import { Snow, StatusLine } from "./scene";
import { Vinyl } from "./vinyl";
import "./style.css";

const mono = JetBrains_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-mono" });
const display = Handjet({ subsets: ["latin", "cyrillic"], axes: ["ELGR", "ELSH"], variable: "--font-display" });
const hand = Caveat({ subsets: ["latin", "cyrillic"], variable: "--font-hand" });

export const metadata: Metadata = {
  title: "Тайный Санта · НИШ",
  description: "Новогодняя почта класса",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export const viewport: Viewport = { themeColor: "#0b0e11", colorScheme: "dark" };

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru" className={`${mono.variable} ${display.variable} ${hand.variable}`}>
    <body>
      <Snow />
      {children}
      <StatusLine />
      <Vinyl />
    </body>
  </html>;
}
