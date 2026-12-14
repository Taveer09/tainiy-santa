# Marketplace and link previews (F03–F04)

Link preview and catalogue search are deliberately separate. A pasted link may yield an unverified title, an image link and a price from the page; input and manual saving remain available when the site returns nothing, times out or denies requests. These observations must never become catalogue-confirmed offers.

## Room endpoints

- POST market/preview with {"url":"https://…"}: found + product metadata, empty, or unavailable. The server scopes the request to an approved member and applies database-backed throttling. HTML is not exposed to the browser. Preview image links are opt-in; the application does not proxy or automatically load them.
- POST market/compare with term, maxMinor, currency and region. For now, the external adapter supplies only offers for KZ/KZT, which is reported explicitly when a request is incompatible. No participant identity, notes or whole wishlist are transmitted. Only explicitly entered terms for this interface, or generic catalogue terms for Smart Budget, are used.

## Optional real catalogue

Configure MARKETPLACE_API_URL as the authorized HTTPS service origin, and MARKETPLACE_API_TOKEN only if its operator requires one. The adapter calls GET /api/products/search with q, maxPrice in tenge, currency and region. The service must return application/json with a products array. If available, partial:true marks a known partial response.

Each record must include id, title, productUrl, marketplace, price in tenge, currency="KZT", inStock=true and a fresh ISO fetchedAt. Optional deliveryCost and deliveryDays are null/absent when unknown. Only an authoritative comparisonKey that denotes the exact variant and quantity can make records comparable across stores. Keep those exact keys identical across stores and distinct when model, variant or pack quantity differs. The adapter validates the links and values, converts numbers to minor units and omits stale or invalid records. Unknown shipping is never reported as free.

With no authorized catalog configured the interface shows an honest unavailable state; it never fabricates inventory, shipping, offers, or comparisons. This is an optional upstream service, not a marketplace crawler built into Tainiy Santa.

Run offline tests: node --test tests/marketplace-v2.test.mjs. Their transport is injected; they do not require a live service or credentials.
