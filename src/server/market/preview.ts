import { Resolver } from "node:dns/promises";
import http from "node:http";
import https from "node:https";
import { BlockList, isIP, type LookupFunction } from "node:net";
import type { ProductPreviewData, ProductPreviewResult } from "./preview-types";

export const previewLimits = Object.freeze({ maxBytes: 512 * 1024, deadlineMs: 3500, maxRedirects: 3 });
export class PreviewBlocked extends Error {}
class PreviewUnavailable extends Error {}

const reserved = new BlockList();
for (const [address, prefix] of [
  ["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8],
  ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.0.2.0", 24],
  ["192.88.99.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["198.51.100.0", 24],
  ["203.0.113.0", 24], ["224.0.0.0", 3],
] as const) reserved.addSubnet(address, prefix, "ipv4");
for (const [address, prefix] of [
  ["2001::", 23], ["2001:db8::", 32], ["2002::", 16], ["3fff::", 20],
] as const) reserved.addSubnet(address, prefix, "ipv6");
const globalV6 = new BlockList();
globalV6.addSubnet("2000::", 3, "ipv6");

function publicAddress(address: string) {
  const family = isIP(address);
  if (family === 4) return !reserved.check(address, "ipv4");
  return family === 6 && globalV6.check(address, "ipv6") && !reserved.check(address, "ipv6");
}

function externalUrl(raw: string | URL, httpsOnly = false) {
  const source = String(raw);
  if (source.length > 2048) throw new PreviewBlocked();
  let url: URL;
  try { url = new URL(source); } catch { throw new PreviewBlocked(); }
  if ((url.protocol !== "https:" && (httpsOnly || url.protocol !== "http:")) ||
      url.username || url.password || url.port) throw new PreviewBlocked();
  const host = url.hostname.replace(/^\[|\]$/g, "").replace(/\.$/, "");
  if (!host || (!isIP(host) &&
      (!host.includes(".") || /\.(?:localhost|local|internal|home\.arpa|lan|test|example|invalid|onion)$/i.test(host)))) {
    throw new PreviewBlocked();
  }
  if (isIP(host) && !publicAddress(host)) throw new PreviewBlocked();
  url.hash = "";
  return { url, host };
}

type ResponsePage = { status: number; contentType?: string; location?: string; html?: string };
export type PreviewDeps = {
  resolve: (hostname: string, signal: AbortSignal) => Promise<readonly string[]>;
  readPage: (url: URL, address: string, signal: AbortSignal) => Promise<ResponsePage>;
};

async function resolvePublicDomain(hostname: string, signal: AbortSignal) {
  signal.throwIfAborted();
  const resolver = new Resolver();
  const cancel = () => resolver.cancel();
  signal.addEventListener("abort", cancel, { once: true });
  try {
    const answers = await Promise.allSettled([resolver.resolve4(hostname), resolver.resolve6(hostname)]);
    signal.throwIfAborted();
    const addresses: string[] = [];
    for (const answer of answers) {
      if (answer.status === "fulfilled") addresses.push(...answer.value);
      else if (answer.reason?.code !== "ENODATA" && answer.reason?.code !== "ENOTFOUND") {
        throw new PreviewUnavailable();
      }
    }
    return addresses;
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

function pinnedLookup(address: string): LookupFunction {
  return (_hostname, options, callback) => {
    const family = isIP(address);
    if (options.all) {
      (callback as unknown as (error: null, addresses: { address: string; family: number }[]) => void)(null, [{ address, family }]);
    } else {
      callback(null, address, family);
    }
  };
}

function fetchPage(url: URL, address: string, signal: AbortSignal): Promise<ResponsePage> {
  return new Promise((resolve, reject) => {
    const transport = url.protocol === "https:" ? https : http;
    const req = transport.get(url, {
      agent: false,
      lookup: pinnedLookup(address),
      signal,
      headers: { Accept: "text/html, application/xhtml+xml", "Accept-Encoding": "identity", "User-Agent": "TainiySantaProductPreview" },
    }, response => {
      const status = response.statusCode ?? 0;
      const { location, "content-type": contentType, "content-encoding": encoding, "content-length": declaredBytes } = response.headers;
      if ([301, 302, 303, 307, 308].includes(status)) {
        resolve({ status, location });
        response.destroy();
        return;
      }
      if (status < 200 || status >= 300 || !isHtml(contentType) ||
          (encoding && encoding !== "identity") || (declaredBytes && Number(declaredBytes) > previewLimits.maxBytes)) {
        reject(new PreviewUnavailable());
        response.destroy();
        return;
      }
      let size = 0;
      const chunks: Buffer[] = [];
      response.on("data", (chunk: Buffer) => {
        size += chunk.length;
        if (size > previewLimits.maxBytes) {
          reject(new PreviewUnavailable());
          response.destroy();
          return;
        }
        chunks.push(chunk);
      });
      response.once("aborted", () => reject(new PreviewUnavailable()));
      response.once("error", reject);
      response.once("end", () => {
        const label = /;\s*charset\s*=\s*["']?([a-z0-9_-]+)/i.exec(contentType ?? "")?.[1] ?? "utf-8";
        let decoder: TextDecoder;
        try { decoder = new TextDecoder(label); } catch { decoder = new TextDecoder(); }
        resolve({ status, contentType, html: decoder.decode(Buffer.concat(chunks)) });
      });
    });
    req.once("error", reject);
  });
}
function isHtml(type?: string) {
  return /^(?:text\/html|application\/xhtml\+xml)(?:\s*;|$)/i.test(type ?? "");
}

async function previewPage(raw: string, deps: PreviewDeps) {
  const signal = AbortSignal.timeout(previewLimits.deadlineMs);
  let current: string | URL = raw;
  let followHttps = false;
  for (let hop = 0; hop <= previewLimits.maxRedirects; hop++) {
    const { url, host } = externalUrl(current, followHttps);
    const addresses = isIP(host) ? [host] : await deps.resolve(host, signal);
    signal.throwIfAborted();
    if (!addresses.length) throw new PreviewUnavailable();
    if (!addresses.every(publicAddress)) throw new PreviewBlocked();
    const page = await deps.readPage(url, addresses[0], signal);
    if ([301, 302, 303, 307, 308].includes(page.status)) {
      if (!page.location || hop === previewLimits.maxRedirects) throw new PreviewUnavailable();
      try { current = new URL(page.location, url); } catch { throw new PreviewUnavailable(); }
      followHttps ||= url.protocol === "https:";
      continue;
    }
    if (page.status < 200 || page.status >= 300 || !isHtml(page.contentType) ||
        typeof page.html !== "string" || Buffer.byteLength(page.html) > previewLimits.maxBytes) {
      throw new PreviewUnavailable();
    }
    return parseProductPage(page.html, url);
  }
  throw new PreviewUnavailable();
}

const entities: Record<string, string> = { amp: "&", quot: '"', apos: "'", lt: "<", gt: ">", nbsp: " " };
function decode(value: string) {
  return value.replace(/&(#x[0-9a-f]{1,6}|#\d{1,7}|[a-z]{2,8});/gi, (match, token: string) => {
    const t = token.toLowerCase();
    if (t[0] !== "#") return entities[t] ?? match;
    const n = t[1] === "x" ? Number.parseInt(t.slice(2), 16) : Number.parseInt(t.slice(1), 10);
    return n > 0 && n <= 0x10ffff && !(n >= 0xd800 && n <= 0xdfff) ? String.fromCodePoint(n) : match;
  });
}
function clean(value: unknown, limit: number) {
  if (typeof value !== "string") return null;
  return decode(value).replace(/[\x00-\x1f\x7f]/g, " ").replace(/\s+/g, " ").trim().slice(0, limit) || null;
}
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
}
function product(root: unknown) {
  const queue = [root];
  for (let i = 0; i < queue.length && i < 128; i++) {
    const item = queue[i];
    if (Array.isArray(item)) { queue.push(...item.slice(0, 64)); continue; }
    const data = object(item);
    const kinds = Array.isArray(data["@type"]) ? data["@type"] : [data["@type"]];
    if (kinds.some(kind => typeof kind === "string" && /^(?:https?:\/\/schema\.org\/)?Product$/i.test(kind))) return data;
    if (data["@graph"]) queue.push(data["@graph"]);
  }
  return {};
}
const ISO_CURRENCIES = new Set(Intl.supportedValuesOf("currency"));
function money(value: unknown, rawCurrency: unknown) {
  const currency = typeof rawCurrency === "string" ? rawCurrency.trim().toUpperCase() : "";
  if (!ISO_CURRENCIES.has(currency)) return null;
  const places = new Intl.NumberFormat("en", { style: "currency", currency }).resolvedOptions().maximumFractionDigits ?? 2;
  let amount = typeof value === "number" || typeof value === "string" ? String(value).trim().replace(/[\u00a0\u202f ]/g, "") : "";
  if (!/^\d[\d,.]{0,20}$/.test(amount)) return null;
  if (amount.includes(",") && amount.includes(".")) {
    const decimal = amount.lastIndexOf(",") > amount.lastIndexOf(".") ? "," : ".";
    const grouping = decimal === "," ? "." : ",";
    amount = amount.split(grouping).join("").replace(decimal, ".");
  } else if (/^\d{1,3}(?:[.,]\d{3})+$/.test(amount) && places < 3 && typeof value !== "number") {
    amount = amount.replace(/[,.]/g, "");
  } else {
    amount = amount.replace(",", ".");
  }
  const [whole, fraction = "", ...extra] = amount.split(".");
  if (extra.length || !/^\d+$/.test(whole) || !/^\d*$/.test(fraction) || fraction.length > places || (amount.endsWith("."))) return null;
  const minor = Number(whole) * 10 ** places + Number(fraction.padEnd(places, "0"));
  return Number.isSafeInteger(minor) && minor >= 0 && minor <= 100_000_000_000 ? { minor, currency } : null;
}
export function parseProductPage(html: string, base: URL): ProductPreviewData {
  html = html.slice(0, previewLimits.maxBytes);
  const meta = new Map<string, string>();
  for (const tag of html.matchAll(/<meta\b[^>]{1,4096}>/gi)) {
    if (meta.size >= 100) break;
    const attrs = new Map<string, string>();
    for (const match of tag[0].matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s'"=<>]+))/g)) {
      attrs.set(match[1].toLowerCase(), match[2] ?? match[3] ?? match[4]);
    }
    const name = (attrs.get("property") ?? attrs.get("name") ?? "").toLowerCase();
    const value = attrs.get("content");
    if (name && value && !meta.has(name)) meta.set(name, value);
  }
  let primary: Record<string, unknown> = {};
  for (const script of html.matchAll(/<script\b([^>]{0,1024})>([\s\S]*?)<\/script\s*>/gi)) {
    if (!/\btype\s*=\s*(?:"application\/ld\+json"|'application\/ld\+json'|application\/ld\+json(?:\s|$))/i.test(script[1])) continue;
    if (script[2].length > 128 * 1024) continue;
    try { primary = product(JSON.parse(script[2])); } catch { continue; }
    if (Object.keys(primary).length) break;
  }
  const offers = Array.isArray(primary.offers) ? primary.offers.slice(0, 24) : [primary.offers];
  let price = null;
  for (const item of offers) {
    const offer = object(item);
    const spec = object(offer.priceSpecification);
    price = money(offer.price ?? offer.lowPrice ?? spec.price, offer.priceCurrency ?? spec.priceCurrency);
    if (price) break;
  }
  price ??= money(meta.get("product:price:amount") ?? meta.get("og:price:amount"),
    meta.get("product:price:currency") ?? meta.get("og:price:currency"));
  const picture = Array.isArray(primary.image) ? primary.image[0] : primary.image;
  const image = clean(
    (typeof picture === "string" ? picture : object(picture).url ?? object(picture).contentUrl) ??
    meta.get("og:image:secure_url") ?? meta.get("og:image") ?? meta.get("twitter:image"), 2048,
  );
  let imageUrl = null;
  if (image) {
    try { imageUrl = externalUrl(new URL(image, base), true).url.href; } catch { /* optional */ }
  }
  return {
    url: base.href,
    title: clean(primary.name, 120) ?? clean(meta.get("og:title") ?? meta.get("twitter:title") ?? /<title[^>]*>([^<]{1,1000})<\/title>/i.exec(html)?.[1], 120),
    imageUrl,
    priceMinor: price?.minor ?? null,
    currency: price?.currency ?? null,
    store: clean(meta.get("og:site_name"), 60) ?? base.hostname,
  };
}

export async function previewProduct(raw: string, deps: PreviewDeps = { resolve: resolvePublicDomain, readPage: fetchPage }): Promise<ProductPreviewResult> {
  try {
    const product = await previewPage(raw, deps);
    return product.title || product.imageUrl || product.priceMinor !== null ? { status: "found", product } : { status: "empty" };
  } catch (error) {
    if (error instanceof PreviewBlocked) throw error;
    return { status: "unavailable" };
  }
}
