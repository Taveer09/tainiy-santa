"use client";

import dynamic from "next/dynamic";
import { useId, useState } from "react";
import { useProductLocale } from "../locale";
import { isGroupInviteUrl } from "../../product/invites";

const QRCodeSVG = dynamic(() => import("qrcode.react").then(module => module.QRCodeSVG), { ssr: false });

const COPY = {
  ru: { show: "Показать QR", hide: "Скрыть QR", badge: "QR-код приглашения в комнату", download: "Скачать QR (.svg)" },
  kk: { show: "QR кодын көрсету", hide: "QR кодын жасыру", badge: "Бөлмеге шақырудың QR коды", download: "QR кодын жүктеу (.svg)" },
  en: { show: "Show QR", hide: "Hide QR", badge: "Room invitation QR code", download: "Download QR (.svg)" },
};

export function RoomInviteQr({ invite, origin }: { invite: string; origin: string }) {
  const id = useId();
  const { locale } = useProductLocale();
  const copy = COPY[locale];
  const [open, setOpen] = useState(false);
  const [svg, setSvg] = useState<SVGSVGElement | null>(null);
  if (!isGroupInviteUrl(invite, origin)) return null;

  return <>
    <button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(show => !show)}>
      {open ? copy.hide : copy.show}
    </button>
    <div id={id} hidden={!open} data-room-invite-qr>
      {open && <>
        <QRCodeSVG ref={setSvg} value={invite} level="M" size={192} marginSize={4} bgColor="#fff" fgColor="#191713"
          title={copy.badge} role="img" aria-label={copy.badge} />
        <div className="room-actions">
          <button type="button" disabled={!svg} onClick={() => {
            if (!svg) return;
            const xml = new XMLSerializer().serializeToString(svg);
            const blobUrl = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml;charset=utf-8" }));
            const link = document.createElement("a");
            link.href = blobUrl;
            link.download = "tainiy-santa-invite.svg";
            document.body.appendChild(link);
            link.click();
            link.remove();
            setTimeout(() => URL.revokeObjectURL(blobUrl), 10_000);
          }}>{copy.download}</button>
        </div>
      </>}
    </div>
  </>;
}
