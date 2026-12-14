/** The same public room-code invitation used by copy/share, never the recovery URL. */
export function groupInviteUrl(origin: string, code: string): string {
  if (!/^(?:[2-9A-HJ-NP-Za-hj-np-z]{5}|[A-Fa-f0-9]{10})$/.test(code)) return "";
  try {
    const base = new URL(origin);
    if ((base.protocol !== "https:" && base.protocol !== "http:") || base.origin !== origin) return "";
    const url = new URL("/rooms", base);
    url.searchParams.set("code", code);
    return url.href;
  } catch { return ""; }
}

export function isGroupInviteUrl(value: string, origin: string): boolean {
  try {
    const url = new URL(value);
    return url.href === groupInviteUrl(origin, url.searchParams.get("code") ?? "");
  } catch { return false; }
}
