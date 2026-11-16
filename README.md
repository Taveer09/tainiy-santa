<p align="center">
  <img src="docs/banner.svg" alt="Secret Santa" width="100%">
</p>

A private Secret Santa site. Everyone gets a personal invite link, keeps a wishlist and can anonymously ask anyone else what they'd like as a gift. The draw itself happens offline: the site never knows who is giving to whom.

**Next.js 16 · React 19 · Postgres · Zod** — deployed on Vercel Hobby with Supabase Free.

---

## How it works

**The organizer** seeds the participants with one command and gets a personal link for each. Links are sent out in private messages.

**A participant** opens their link and lands in a winter-mail themed app with three sections:

| Section | What's inside |
| --- | --- |
| **Class** | One envelope per participant, each holding their wishlist |
| **My wishlist** | Up to 12 ideas (title, link, note), a "please don't gift" field and a "surprises welcome" toggle |
| **Mail** | Anonymous questions and replies. The recipient sees "Anonymous Santa", never the sender's name |

**On exchange day** one command closes the event: every invite and session is revoked and no data is served anymore.

## Getting started

Requires Node.js 20+. Tests need no external database: they spin up an in-memory Postgres (PGlite) and a dev server on `127.0.0.1:3387`.

```bash
npm ci
npm run typecheck
npm run test:integration
```

Browser flow at 390 px and 1440 px:

```bash
npx playwright install chromium --only-shell
npm run test:e2e
```

<details>
<summary><b>Running locally against a real database</b></summary>

1. Copy `.env.example` to `.env.local` and fill in the variables.
2. Apply the schema: `npm run class -- migrate`.
3. Seed participants: `npm run --silent class -- seed names.json`.
4. Run `npm run dev` and open any of the generated links.

</details>

### Environment variables

| Variable | Used by | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | App | Connection as a restricted role. On Supabase, use the transaction pooler |
| `ADMIN_DATABASE_URL` | CLI | Admin connection for migrations and organizer commands |
| `SITE_ORIGIN` | App, CLI | The only Origin allowed to make changes, and the base URL for invite links. Defaults to `http://localhost:3000` |

## Organizer CLI

All commands connect through `ADMIN_DATABASE_URL`.

```bash
npm run class -- migrate                         # apply db/schema.sql
npm run class -- grant santa_app                 # give the app role minimal privileges
npm run --silent class -- seed names.json        # create participants, print JSON with links
npm run class -- reissue <UUID>                  # new link, existing sessions stay
npm run class -- reissue <UUID> --revoke         # new link, everything old revoked
npm run class -- close --confirm                 # close the event
```

`seed` expects a JSON array of exactly 14 names (1–50 characters each) and only runs on an empty database. Treat the links as secrets: keep the file outside the repo (`umask 077`) and delete it once they're sent.

## API

A single handler in `src/app/api/[...path]/route.ts`. Every response is `Cache-Control: private, no-store`; state-changing requests must come from the allowed `Origin`.

| Request | Response |
| --- | --- |
| `POST /api/session` `{token}` | Session cookie and `204`. Any invalid token gets the same `401` |
| `DELETE /api/session` | Sign out: session revoked, cookie cleared |
| `GET /api/class` | Current participant and the full list |
| `GET /api/class/:id` | Someone's wishlist |
| `GET /api/me/wishlist` | Your own wishlist |
| `PUT /api/me/wishlist` `{items, avoid, surprise, version}` | Save. A stale version returns `409` |
| `GET /api/threads` | Your inbox and sent questions |
| `POST /api/threads` `{recipientId, body}` | New question. Up to 5 per day, then `429` |
| `GET /api/threads/:id` | A conversation. Anyone outside it gets `404` |
| `POST /api/threads/:id/messages` `{body}` | Reply in a conversation |

Sending questions and replies requires an `Idempotency-Key` header with a UUID, so a retried request never creates a duplicate.

**Limits:** 12 ideas per list · title up to 120 characters · note up to 300 · "don't gift" and messages up to 500 · links must be `http(s)`.

## Privacy

- The database stores only SHA-256 hashes of invite and session tokens; the tokens themselves stay with participants.
- Invite links are single-use and expire after 7 days. Redeeming a link and creating the session is one query, so two simultaneous sign-ins with the same link produce one session.
- The `santa_session` cookie is `HttpOnly`, `SameSite=Lax` and `Secure` in production. Sessions last 30 days.
- The recipient of a question never sees the sender's name or ID — not in the API, not in the HTML. The integration test checks this.
- An organizer with direct database access can technically find out who asked.
- Once the event is closed, every request gets `401`, even with a valid session.

## Project structure

```
src/app/page.tsx             Class, My wishlist, Mail
src/app/join/page.tsx        sign-in from an invite
src/app/api/[...path]/       the whole HTTP API
src/contracts.ts             Zod schemas and types
src/server/                  database connection, tokens
db/schema.sql                the santa schema
scripts/class.mjs            organizer CLI
tests/                       integration and browser tests
docs/RUNBOOK.md              deployment and shutdown
cases/secret-santa/          original plan and tasks
```

## Deployment

Step by step — Supabase, roles, Vercel, separate Preview and Production, sending out links and closing the event — in [docs/RUNBOOK.md](docs/RUNBOOK.md) (in Russian).

## Audio credits

Channel 666 uses an edited excerpt of **bong1.wav** from [Metal Impact Sounds by Brian MacIntosh (BMacZero)](https://opengameart.org/content/metal-impact-sounds), released under [CC0](https://creativecommons.org/publicdomain/zero/1.0/).
