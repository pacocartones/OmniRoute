import test from "node:test";
import type { TestContext } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omniroute-cli-cache-routes-"));
process.env.DATA_DIR = dataDir;
const { resetDbInstance } = await import("../../src/lib/db/core.ts");
const { updateSettings } = await import("../../src/lib/db/settings.ts");
const { getCachedResponse, getMemoryCacheStats, setCachedResponse } =
  await import("../../src/lib/semanticCache.ts");
const cacheRoute = await import("../../src/app/api/cache/route.ts");
const statsRoute = await import("../../src/app/api/cache/stats/route.ts");
const unknownRoute = await import("../../src/app/api/[...omnirouteApiCatchAll]/route.ts");
const { runCacheClearCommand, runCacheStatusCommand } =
  await import("../../bin/cli/commands/cache.mjs");

type Handlers = Record<string, ((request: never) => Promise<Response>) | undefined>;
const routes: Record<string, Handlers> = {
  "/api/cache": { GET: cacheRoute.GET, DELETE: cacheRoute.DELETE },
  "/api/cache/stats": { GET: statsRoute.GET, DELETE: statsRoute.DELETE },
};
const answer = { choices: [{ message: { role: "assistant", content: "hello" } }] };

test.after(() => {
  resetDbInstance();
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

/** Sends the command's requests to the real route handlers and collects what it prints. */
async function serveRoutes(t: TestContext) {
  await updateSettings({ requireLogin: false });
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    if (url.pathname === "/api/health") return Response.json({ status: "ok" });
    const request = new Request(url, { method: init?.method });
    const handlers = routes[url.pathname];
    if (!handlers) return unknownRoute.POST(request);
    return handlers[request.method]?.(request as never) ?? new Response(null, { status: 405 });
  });
  const lines: string[] = [];
  const collect = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "));
  };
  t.mock.method(console, "log", collect);
  t.mock.method(console, "error", collect);
  return lines;
}

test("cache clear --yes empties the semantic cache", async (t) => {
  const lines = await serveRoutes(t);
  setCachedResponse("sig-cli-cache-clear", "gpt-4o", answer, 1);
  assert.ok(getCachedResponse("sig-cli-cache-clear"));

  const exitCode = await runCacheClearCommand({ yes: true });

  assert.equal(exitCode, 0, lines.join("\n"));
  assert.equal(getCachedResponse("sig-cli-cache-clear"), null);
});

test("cache status prints the hits the server counted", async (t) => {
  const lines = await serveRoutes(t);
  setCachedResponse("sig-cli-cache-status", "gpt-4o", answer, 1);
  assert.ok(getCachedResponse("sig-cli-cache-status"));
  const { hits, size } = getMemoryCacheStats();
  assert.ok(hits > 0);

  assert.equal(await runCacheStatusCommand({}), 0);

  const counters = lines.filter((line) => /^ {2}\S/.test(line));
  assert.deepEqual(counters, [`  Semantic hits:   ${hits}`, `  Size:            ${size}`]);
});
