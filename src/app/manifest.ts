import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/", start_url: "/", scope: "/", display: "standalone", lang: "ru",
    name: "Тайный Санта", short_name: "Тайный Санта",
    background_color: "#0b0e11", theme_color: "#0b0e11",
    icons: [
      { src: "/push-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/push-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
