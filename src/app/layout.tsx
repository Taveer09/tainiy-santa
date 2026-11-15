import type { Metadata } from "next";
import "./style.css";

export const metadata: Metadata = {
  title: "Тайный Санта · НИШ",
  description: "Новогодняя почта класса",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="ru"><body>{children}</body></html>;
}
