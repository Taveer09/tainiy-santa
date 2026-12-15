# Independent UX checks

Run from a clean checkout (`npm ci`, no `.env*` files other than the example). Browser binaries must already be installed. This starts a **local, disposable** app against fresh synthetic in-memory databases, then closes them. It does not use a deployed app, a real DB, AI, payment, or any other external service.

```sh
SANTA_UX_RUN=1 SANTA_UX_STRICT=1 SANTA_UX_DIR=/tmp/santa-after node tests/ux-polish-fixture.mjs
```

`SANTA_UX_ENGINE=webkit` or `firefox` uses the corresponding Playwright engine if available; `SANTA_CHROMIUM` optionally points to an installed Chromium. `SANTA_UX_PORT` selects the loopback port. For a production-mode comparison, first build from the same clean checkout, then use `SANTA_UX_PRODUCTION=1` to run the compiled server. Set `SANTA_UX_REPO` to test another local checkout with its own installed dependencies. `SANTA_UX_ONLY=flow` or `responsive` narrows the suite. Omit strict mode to measure a baseline with known layout defects.

The output directory contains full-page 390px and 1440px screenshots, an organizer and a member getting into the same room, an organizer-only draw, and `report.json` with eight responsive widths (320–1920px), additional RU/KK/EN coverage, visible-action positions, keyboard navigation and synthetic no-think timings. Use matching viewport, build mode and browser to compare results. Local browser interaction timings are not first-time human usability research or network measurements. Touch tests are emulation, not physical-device results. Raw room screenshots contain only local synthetic room/participant data and should not be used as live invitations.

For offline visual matching in Webpack development mode, Next's `NEXT_FONT_GOOGLE_MOCKED_RESPONSES` can point to a locally generated, trusted font fixture using the existing build's cached font bytes. Use the same fonts for both runs; don't treat fallback-font screenshots as matched comparisons.
