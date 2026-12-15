<div align="center">

<a href="https://tainiy-santa.vercel.app"><img src="docs/winter-post.jpg" width="100%" alt="TAINIY SANTA — Christmas is a Secret. A festive illustration with pixel characters, red ribbons and a QR code."></a>

# TAINIY SANTA

**CHRISTMAS IS A SECRET.**

A little mystery. A lot of magic.  
Your friends, their wishes, and a winter post office full of secrets.

[![Open the winter post office](https://img.shields.io/badge/OPEN_THE_WINTER_POST_OFFICE-9E2838?style=for-the-badge&logoColor=FFF4D9)](https://tainiy-santa.vercel.app)

[![Next.js](https://img.shields.io/badge/NEXT.JS_16-122C24?style=flat-square&logo=nextdotjs&logoColor=F4E7CA)](https://nextjs.org/)
[![React](https://img.shields.io/badge/REACT_19-122C24?style=flat-square&logo=react&logoColor=F4E7CA)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TYPESCRIPT-122C24?style=flat-square&logo=typescript&logoColor=F4E7CA)](https://www.typescriptlang.org/)
[![PostgreSQL](https://img.shields.io/badge/POSTGRESQL-122C24?style=flat-square&logo=postgresql&logoColor=F4E7CA)](https://www.postgresql.org/)

[The film](#the-film) · [The experience](#the-experience) · [Getting started](#getting-started) · [Privacy](#privacy)

</div>

---

## The film

<div align="center">

<a href="docs/christmas-is-a-secret-silent.mp4"><img src="docs/christmas-is-a-secret.gif" width="100%" alt="Animated preview of the English Tainiy Santa campaign: envelopes, name draws and gift ideas."></a>

**CHRISTMAS IS A SECRET — Official campaign**  
English edition · 36 seconds · 16:9

[Watch the full English V5 film (silent MP4)](docs/christmas-is-a-secret-silent.mp4)

<sub>The public edition is silent.</sub>

</div>

---

## The experience

Secret Santa should feel like opening a letter, not filling out a spreadsheet. Tainiy Santa turns a group gift exchange into a playful winter post office: handwritten wishes, sealed envelopes, pixel characters, anonymous mail and the excitement of finding out who picked your name.

<img src="docs/postcards.jpg" width="100%" alt="Three scenes from the campaign: winter mail, gift ideas and Grand Reveal.">

| 01 — Gather your friends | 02 — Make a wish | 03 — Keep it secret |
| :--- | :--- | :--- |
| Create a room and share an invite link or QR code. | Write a wishlist, add gift links and tell your Santa what you like. | Draw names online, open your personal envelope and plan a surprise. |
| **04 — Find the gift** | **05 — Send a letter** | **06 — Reveal the magic** |
| Explore gift ideas and build a gift plan within your budget. | Ask anonymous questions and exchange messages. | Celebrate on exchange day, guess your Santa and create a shareable keepsake. |

### Inside the winter post office

| Feature | What it brings to the celebration |
| :--- | :--- |
| Private rooms | Host and participant views, join requests and shareable invitations. |
| Secret draw | Server-side assignments for online rooms; offline exchange remains available. |
| Wishlists | Ideas, product links, notes, gift preferences and room mail. |
| Gift workshop | AI-assisted suggestions and local fallback ideas, including for empty wishlists. |
| Smart Budget | Gift planning against a room budget; live offers depend on a configured marketplace provider. |
| Anonymous chat | Secret messages between authorized participants. |
| Grand Reveal | Date-gated reveal, guesses, gift statuses, thank-you notes and shareable Stories. |
| Winter atmosphere | Retro typography, envelopes, seasonal decorations and animated interactions. |
| Interactive demo | Explore the flow with synthetic data and no real participant assignments. |
| Languages | Russian, Kazakh and English. |

> **Release note:** This README describes the 2.x development version. The production deployment may still run an earlier version. New exchange features are designed for rooms with online draws; optional external providers require separate configuration. See [release and migration notes](docs/V2-RELEASE.md).

## Getting started

**Requirements:** Node.js 20+, npm. The integration tests use local PGlite databases and do not require production credentials.

```bash
git clone https://github.com/Taveer09/tainiy-santa.git
cd tainiy-santa
git switch feature/v2-ux-polish
npm ci
npm run dev
```

Open `http://localhost:3000/demo` to explore the synthetic demo. For real rooms or legacy class sessions, configure separate test databases first.

<details>
<summary><b>Configuration & database setup</b></summary>

<br>

Copy `.env.example` to `.env.local`. Keep credentials outside version control.

| Variable | Purpose |
| :--- | :--- |
| `DATABASE_URL` | Restricted connection for the legacy class flow. |
| `ADMIN_DATABASE_URL` | Administrative connection for local class CLI commands. |
| `ROOMS_DATABASE_URL` | Separate restricted connection for rooms. |
| `SITE_ORIGIN` | Allowed origin and invite base URL, when configured. |
| `OPENROUTER_API_KEY` | Optional gift-assistant provider; local fallback works without it. |
| `MARKETPLACE_API_URL`, `MARKETPLACE_API_TOKEN` | Optional marketplace provider settings. |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | Web push configuration. |

Apply the relevant schema only to its intended database. See [the deployment runbook](docs/RUNBOOK.md) and [2.0 migration notes](docs/V2-RELEASE.md) before running migrations. Never use production credentials for local development or preview tests.

</details>

### Development checks

```bash
npm run typecheck
npm run lint
npm run i18n:check
node --test tests/*.test.mjs
npm run test:integration
npm run build
npx playwright install chromium --only-shell
npm run test:e2e
```

## Privacy

A surprise is only fun when it stays a surprise. The application separates room and legacy class data, uses restricted database roles and protects access to private room information. Online assignments are handled server-side; offline draws do not need stored assignments. The date-gated reveal is enforced on the server.

Keep invite and recovery links private. An administrator with direct database access is not equivalent to an ordinary participant. External marketplace and AI services are optional, and their configuration must not expose private participant data.

## Under the wrapping paper

| Layer | Technology |
| :--- | :--- |
| Application | Next.js, React, TypeScript |
| Validation | Zod |
| Persistence | PostgreSQL / Supabase |
| Testing | Node.js tests, PGlite, Playwright |
| Hosting | Vercel |

```text
src/app/        Pages, UI and HTTP routes
src/server/     Server-side application logic
db/            Class and room database schemas
scripts/        Organizer CLI and development checks
tests/          Integration, unit and browser tests
docs/           Runbooks, migration notes and campaign media
```

[Deployment runbook](docs/RUNBOOK.md) · [Release & migration notes](docs/V2-RELEASE.md)

<details>
<summary><b>Legacy class flow & organizer CLI</b></summary>

<br>

The original class flow remains available: private personal invitations, wishlists and anonymous questions. The organizer CLI uses `ADMIN_DATABASE_URL`.

```bash
npm run class -- migrate
npm run class -- grant santa_app
npm run --silent class -- seed names.json
npm run class -- reissue <UUID>
npm run class -- reissue <UUID> --revoke
npm run class -- close --confirm
```

The legacy seed command expects exactly 14 names and an empty class database. Treat generated invitation links as secrets. See the runbook for details.

</details>

## Credits

Created by [Taveer09](https://github.com/Taveer09).

Campaign soundtrack: **Last Christmas — Wham!**. Music rights belong to the respective rights holders. Public distribution of the soundtrack requires the appropriate permissions.

The original app's Channel 666 uses an edited excerpt of **bong1.wav** from [Metal Impact Sounds by Brian MacIntosh (BMacZero)](https://opengameart.org/content/metal-impact-sounds), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).

---

<div align="center">

**A LETTER. A WISH. A LITTLE CHRISTMAS MAGIC.**

[Enter the winter post office](https://tainiy-santa.vercel.app)

<sub>Delivered with care · North Pole Post Office</sub>

</div>
