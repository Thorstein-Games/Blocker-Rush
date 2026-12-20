import { defineConfig } from "@playwright/test";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

const __dirname = dirname(fileURLToPath(import.meta.url));

// Multiplayer specs need a real megingjord server. Defaults to a sibling
// checkout (../megingjord next to this repo); override with MEGINGJORD_DIR.
// Both servers are started automatically, or reused if already running.
const megingjordDir =
  process.env.MEGINGJORD_DIR ?? resolve(__dirname, "../../../megingjord");
// E2E_NO_MEGINGJORD=1 runs only the single-player specs, without starting
// megingjord (e.g. CI without access to that repo).
const webPort = Number(process.env.E2E_PORT ?? 3000);
const gamePort = Number(process.env.E2E_GAME_PORT ?? 2567);
const origin = `http://localhost:${webPort}`;
const withMegingjord = !process.env.E2E_NO_MEGINGJORD;

export default defineConfig({
  testDir: "./e2e",
  // *.prod.spec.ts need a production build: playwright.prod.config.ts.
  testIgnore: ["**/*.prod.spec.ts", ...(withMegingjord ? [] : ["**/*multiplayer*"])],
  timeout: 30_000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: origin,
    trace: "retain-on-failure",
  },
  webServer: [
    ...(withMegingjord ? [megingjordServer()] : []),
    {
      command: `pnpm exec next dev -p ${webPort}`,
      cwd: __dirname,
      // Don't load the shared Thorstein Games bar from production in tests.
      env: { NEXT_PUBLIC_TG_BAR_SRC: "", NEXT_PUBLIC_DEV_GAME_PORT: String(gamePort) },
      url: `${origin}/blocker-rush`,
      timeout: 60_000,
      reuseExistingServer: true,
    },
  ],
});

function megingjordServer() {
  return {
    // The dev script frees port 2567, even when a different port is selected.
    command: "pnpm exec ts-node-dev --transpile-only src/index.ts",
    cwd: megingjordDir,
    url: `http://localhost:${gamePort}/health`,
    timeout: 60_000,
    reuseExistingServer: true,
    // Megingjord's per-IP matchmake rate limit (default 15 req/10s,
    // src/config.ts) exists to stop scripted room-creation spam in
    // production. Every simulated player here shares the same loopback
    // IP, so a handful of tests blows through it — matchmake calls
    // (create/join/joinById) then reject client-side with no visible
    // error, which looks like a UI bug but is actually the guard doing
    // its job. Loosen it only for this local test server.
    env: { MATCHMAKE_RATE_MAX: "1000", PORT: String(gamePort), CORS_ORIGIN: origin },
  };
}
