import assert from "node:assert/strict";
import test from "node:test";
import { parseProductPage, previewProduct, PreviewBlocked } from "../src/server/market/preview.ts";
import { searchOffers, compareCatalogOffers, validateCatalogOffer } from "../src/server/market/catalog.ts";

const shop = new URL("https://catalog.sample-shop.com/section/product");
const document = '<meta property="og:site_name" content="Gift &amp; Co."><meta property="og:title" content="Wrong title">' +
  '<script type="application/ld+json">{"@graph":[{"@type":"Product","name":"Gift &#x2665;","image":"/photo.jpg","offers":{"price":"12 990,10","priceCurrency":"KZT"}}]}</script>';

test("product JSON-LD, fractional price, relative image and organization display name", () => {
  assert.deepEqual(parseProductPage(document, shop), {
    url: shop.href, title: "Gift ♥", imageUrl: "https://catalog.sample-shop.com/photo.jpg",
    priceMinor: 1_299_010, currency: "KZT", store: "Gift & Co.",
  });
});
test("open graph fallback, missing currency and ordinary empty status", async () => {
  const openGraph = '<meta property="og:title" content="Candles"><meta property="og:price:amount" content="1250">';
  assert.equal(parseProductPage(openGraph, shop).title, "Candles");
  assert.equal(parseProductPage(openGraph, shop).priceMinor, null);
  const fake = {
    resolve: async () => ["9.9.9.9"],
    readPage: async () => ({ status: 200, contentType: "text/html", html: "<html></html>" }),
  };
  assert.deepEqual(await previewProduct(shop.href, fake), { status: "empty" });
});
test("only supported public product links reach the transport; unavailable/oversize fall back", async () => {
  let attempts = 0;
  const deps = {
    resolve: async () => ["9.9.9.9"],
    readPage: async () => { attempts++; return { status: 200, contentType: "application/json", html: "{}" }; },
  };
  await assert.rejects(previewProduct("ftp://catalog.sample-shop.com/product", deps), PreviewBlocked);
  assert.equal(attempts, 0);
  assert.equal((await previewProduct(shop.href, deps)).status, "unavailable");
  assert.equal((await previewProduct(shop.href, { ...deps, readPage: async () => ({
    status: 200, contentType: "text/html", html: " ".repeat(600 * 1024),
  }) })).status, "unavailable");
});
test("product preview re-resolves each redirect and pins checked address in fixture transport", async () => {
  const checked = [];
  const seen = [];
  const result = await previewProduct(shop.href, {
    resolve: async host => { checked.push(host); return [host.startsWith("catalog.") ? "9.9.9.9" : "8.8.8.8"]; },
    readPage: async (url, address, signal) => {
      seen.push([url.hostname, address, signal.aborted]);
      return seen.length === 1 ? { status: 302, location: "https://shop.sample-shop.com/p" } :
        { status: 200, contentType: "text/html; charset=UTF-8", html: document };
    },
  });
  assert.equal(result.status, "found");
  assert.deepEqual(checked, ["catalog.sample-shop.com", "shop.sample-shop.com"]);
  assert.deepEqual(seen, [["catalog.sample-shop.com", "9.9.9.9", false], ["shop.sample-shop.com", "8.8.8.8", false]]);
});

const now = Date.parse("2026-01-02T00:00:00Z");
const sample = {
  productUrl: "https://kaspi.kz/shop/p/example", title: "Cable 2 m", id: "one", marketplace: "kaspi", inStock: true,
  currency: "KZT", price: 1000.23, deliveryCost: 0, fetchedAt: new Date(now).toISOString(), comparisonKey: "cable-2m",
};
const second = {
  ...sample, productUrl: "https://www.ozon.kz/product/example", marketplace: "ozon", deliveryCost: null, price: 990,
};
const query = { terms: ["USB cable", "HDMI cable"], maxMinor: 160000, currency: "KZT", region: "KZ" };
function fixture(data) { return new Response(JSON.stringify(data), { headers: { "Content-Type": "application/json; charset=utf-8" } }); }
test("fixed request destination and metadata validate; failed individual searches produce partial results", async () => {
  const calls = [];
  const result = await searchOffers(query, { now, endpoint: "https://products.sample-shop.com/configured", token: "test-credential",
    fetch: async (url, init) => {
      calls.push([url.host, url.pathname, url.searchParams.get("q"), init.redirect]);
      if (url.searchParams.get("q") === "hdmi cable") return new Response("", { status: 503 });
      return fixture({ products: [sample, sample, { ...sample, price: 2000 }, { ...sample, productUrl: "https://www.sample-shop.com/product" }, second] });
    },
  });
  assert.equal(result.status, "partial");
  assert.equal(result.offers.length, 2);
  assert.equal(result.offers.find(offer => offer.marketplace === "kaspi").priceMinor, 100023);
  assert.equal(result.offers.find(offer => offer.marketplace === "ozon").deliveryMinor, null);
  assert.deepEqual(calls, [
    ["products.sample-shop.com", "/api/products/search", "usb cable", "error"],
    ["products.sample-shop.com", "/api/products/search", "hdmi cable", "error"],
  ]);
  assert.deepEqual(compareCatalogOffers(result.offers).map(group => group.map(offer => offer.marketplace)), [["kaspi", "ozon"]]);
});
test("unavailable, empty, wrong currency and oversized are not fabricated offers", async () => {
  const online = { endpoint: "https://products.sample-shop.com", now, fetch: async () => fixture({ products: [] }) };
  assert.equal((await searchOffers(query, { ...online, endpoint: "" })).status, "unavailable");
  assert.deepEqual(await searchOffers({ ...query, currency: "EUR" }, online), { status: "currency", offers: [] });
  assert.deepEqual(await searchOffers(query, online), { status: "empty", offers: [] });
  const tooLarge = await searchOffers(query, { ...online, fetch: async () => fixture({ products: [], note: " ".repeat(300 * 1024) }) });
  assert.deepEqual(tooLarge, { status: "unavailable", offers: [] });
});
test("comparisons never infer exact match from product title alone or different variants", () => {
  const first = validateCatalogOffer(sample, 1, now);
  const unknown = validateCatalogOffer({ ...second, comparisonKey: null }, 1, now);
  const different = validateCatalogOffer({ ...second, comparisonKey: "cable-1m" }, 1, now);
  assert.deepEqual(compareCatalogOffers([first, unknown, different]), []);
});
