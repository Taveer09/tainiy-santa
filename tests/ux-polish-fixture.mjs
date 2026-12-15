import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { setTimeout as wait } from "node:timers/promises";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";

// Start a dedicated loopback-only app with in-memory databases. Do not load deployed
// credentials or configure marketplace, AI, push, or other external integrations.
const repo = path.resolve(process.env.SANTA_UX_REPO || process.cwd());
const port = Number(process.env.SANTA_UX_PORT || 3568);
assert(Number.isInteger(port) && port >= 1024 && port <= 65535, "local test port expected");
for (const file of [".env", ".env.local", ".env.development", ".env.development.local", ".env.production", ".env.production.local"]) {
  assert(!existsSync(path.join(repo, file)), "use a clean checkout with no environment files");
}
const origin = `http://127.0.0.1:${port}`;
const oldDb = await PGlite.create();
const roomDb = await PGlite.create();
const oldSocket = new PGLiteSocketServer({ db: oldDb, host: "127.0.0.1", port: 0, maxConnections: 8 });
const roomSocket = new PGLiteSocketServer({ db: roomDb, host: "127.0.0.1", port: 0, maxConnections: 8 });
let server;
try {
  await oldDb.exec(await readFile(path.join(repo, "db/schema.sql"), "utf8"));
  for (const schema of ["rooms.sql", "rooms-v2.sql"]) {
    await roomDb.exec(await readFile(path.join(repo, "db", schema), "utf8"));
  }
  await oldSocket.start();
  await roomSocket.start();
  const serveArgs = process.env.SANTA_UX_PRODUCTION === "1" ? ["start"] : ["dev", "--webpack"];
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", ...serveArgs, "-H", "127.0.0.1", "-p", String(port)], {
    cwd: repo,
    env: {
      ...Object.fromEntries(["PATH", "HOME", "USER", "LANG", "LC_ALL", "TMPDIR", "LD_LIBRARY_PATH"].flatMap(
        key => process.env[key] === undefined ? [] : [[key, process.env[key]]])),
      ...(process.env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES ? {
        NEXT_FONT_GOOGLE_MOCKED_RESPONSES: process.env.NEXT_FONT_GOOGLE_MOCKED_RESPONSES,
      } : {}),
      NEXT_TELEMETRY_DISABLED: "1",
      DATABASE_URL: `postgres://postgres@${oldSocket.getServerConn()}/postgres`,
      ROOMS_DATABASE_URL: `postgres://postgres@${roomSocket.getServerConn()}/postgres`,
      SITE_ORIGIN: origin,
      ADMIN_DATABASE_URL: "",
      MARKETPLACE_API_URL: "",
      MARKETPLACE_API_TOKEN: "",
      OPENROUTER_API_KEY: "",
      VAPID_PUBLIC_KEY: "",
      VAPID_PRIVATE_KEY: "",
    },
    stdio: "inherit",
  });
  let ready = false;
  for (let n = 0; n < 90 && !ready; n++) {
    const response = await fetch(origin + "/rooms", { signal: AbortSignal.timeout(30_000) }).catch(() => null);
    if (response?.ok) {
      await response.arrayBuffer();
      ready = true;
    } else {
      await wait(300);
    }
  }
  assert(ready, "isolated Next fixture did not start");
  for (const route of ["/", "/rooms/00000000-0000-4000-a000-000000000001", "/demo"]) {
    const response = await fetch(origin + route, { signal: AbortSignal.timeout(30_000) });
    if (response.ok) await response.arrayBuffer();
  }
  console.log("READY " + origin);
  if (process.env.SANTA_UX_RUN === "1") {
    const run = spawn(process.execPath, [fileURLToPath(new URL("./ux-polish-browser.mjs", import.meta.url))], {
      env: { ...process.env, SANTA_UX_ORIGIN: origin }, stdio: "inherit",
    });
    const status = await new Promise((resolve, reject) => {
      run.once("error", reject);
      run.once("exit", resolve);
    });
    process.exitCode = status ?? 1;
  } else {
    await new Promise(resolve => {
      process.once("SIGINT", resolve);
      process.once("SIGTERM", resolve);
      server.once("exit", resolve);
    });
  }
} finally {
  server?.kill("SIGTERM");
  await roomSocket.stop();
  await oldSocket.stop();
  await roomDb.close();
  await oldDb.close();
}
