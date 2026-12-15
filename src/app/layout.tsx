import type { Metadata, Viewport } from "next";
import { Caveat, Handjet, JetBrains_Mono } from "next/font/google";
import { ogCard } from "./og";
import { Snow, StatusLine } from "./scene";
import { VinylLayout } from "./vinyl";
import { ProductLocaleProvider } from "./locale";
import "./style.css";
import "./rooms/rooms.css";
import "./v2-ux-design.css";
import "./horror.css";
import "./postal-motion.css";

const mono = JetBrains_Mono({ subsets: ["latin", "cyrillic"], variable: "--font-mono" });
const display = Handjet({ subsets: ["latin", "cyrillic"], axes: ["ELGR", "ELSH"], variable: "--font-display" });
const hand = Caveat({ subsets: ["latin", "cyrillic"], variable: "--font-hand" });

const description = "Новогодняя почта для своей группы: вишлисты в конвертах, анонимные вопросы Санте и жеребьёвка — на сайте или вживую.";

export const viewport: Viewport = { viewportFit: "cover" };

export const metadata: Metadata = {
  // Absolute link-preview URLs; on Vercel Next falls back to the production domain when SITE_ORIGIN is not set.
  metadataBase: process.env.SITE_ORIGIN ? new URL(process.env.SITE_ORIGIN) : undefined,
  title: "Тайный Санта",
  description,
  openGraph: { type: "website", locale: "ru_RU", siteName: "Тайный Санта", title: "Тайный Санта", description, images: [ogCard] },
  twitter: { card: "summary_large_image" },
  robots: { index: false, follow: false },
  referrer: "no-referrer",
  icons: { apple: "/push-icon-192.png" },
};

// Set the stored theme before the page paints.
const restoreTheme = `try {
  if (JSON.parse(localStorage.getItem("santa:fx"))?.theme === "light") {
    document.documentElement.dataset.theme = "light";
  }
} catch {}
`;

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru" suppressHydrationWarning className={`${mono.variable} ${display.variable} ${hand.variable}`}>
    <head><script dangerouslySetInnerHTML={{ __html: restoreTheme }} /></head>
    <body>
      <ProductLocaleProvider>
        <Snow />
        <VinylLayout>
          {children}
          <StatusLine />
        </VinylLayout>
      </ProductLocaleProvider>
    </body>
  </html>;
}
