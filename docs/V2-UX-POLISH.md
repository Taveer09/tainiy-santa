# Tainiy Santa 2.0: UX polish

Base: integration candidate `408cc792472ad1c1be6728895f1cee5b332c5ba0` (PR #36).
Target branch: `feature/v2-ux-polish`. Do not deploy or modify `main`.

## Design boundaries

The original terminal, pixel envelopes, winter graphics, garland, snow, music,
themes and type are the identity. Improvements should clarify real actions, not
replace the original art. Prefer CSS and semantics over new dependencies. Honor
both the website's effect switches and reduced-motion requests.

## Acceptance

- First visit: clear purpose and create/join/demo; allow resuming a previously
  visited room without an automatic redirect or exposing session information.
- Create: explicit choices, recoverable validation, no decorative wait. Test
  online and in-person modes; optional handoff date stays explicit because it
  gates Grand Reveal. Normal invitation links and manual room codes still work.
- Host and participant should see different, data-driven next steps. Guest
  sessions must not acquire member, match, chat or photo data.
- Test empty and populated wishlists, local Gift Assistant, unavailable catalogue,
  pair chat versus ordinary anonymous mail, thank-you photos and Story downloads.
- User-facing wording should be present in RU/KK/EN, not just the default language.
- Test actual Chromium at 320/375/390/430/768/1024/1440/1920 using disposable
  data; report WebKit/Safari, Firefox and physical devices only if tested.
- Compare matching screenshots and navigation data. Keep claims about emulation,
  hardware and timing separate. Do not use real room codes, people or production
  credentials in fixtures or evidence.
- Production routing, existing source assets, DB schema and server rules must not
  change for UI convenience. Verify current repository visibility before publishing
  any diff. The earlier historical privacy issue is separate; publishing this
  branch does not fix it.
