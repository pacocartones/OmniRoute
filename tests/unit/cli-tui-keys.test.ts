// The TUI Keys tab read `label`, `scope` and `active`, which /api/v1/registered-keys does not
// send, so every key was listed by its id and marked active, also after it was revoked.
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import test from "node:test";
import { stripVTControlCharacters } from "node:util";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "omniroute-tui-keys-"));
process.env.DATA_DIR = dataDir;
delete process.env.INITIAL_PASSWORD; // with a login password the route would answer 401
const keysRoute = await import("../../src/app/api/v1/registered-keys/route.ts");
const { issueRegisteredKey, revokeRegisteredKey } =
  await import("../../src/lib/db/registeredKeys.ts");
const { resetDbInstance } = await import("../../src/lib/db/core.ts");

test.after(() => {
  resetDbInstance();
  fs.rmSync(dataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 });
});

function issue(name: string) {
  const key = issueRegisteredKey({ name });
  assert.ok("rawKey" in key);
  return key;
}

test("the TUI Keys tab shows a revoked key as not active, with its name and prefix", async (t) => {
  const live = issue("live-key");
  const revoked = issue("revoked-key");
  assert.equal(revokeRegisteredKey(revoked.id), true);

  const { createElement } = await import("react");
  const { render } = await import("ink");
  const { default: Keys } = await import("../../bin/cli/tui/tabs/Keys.jsx");
  // Mocked after the imports: ink loads its layout engine through fetch.
  t.mock.method(globalThis, "fetch", async (input: RequestInfo | URL) =>
    keysRoute.GET(new Request(String(input)))
  );
  let frames = "";
  const stdout = Object.assign(new PassThrough(), { columns: 100, rows: 30 });
  stdout.on("data", (chunk) => (frames += String(chunk)));
  const noop = () => {};
  const stdin = Object.assign(new PassThrough(), {
    isTTY: true,
    setRawMode: noop,
    ref: noop,
    unref: noop,
  });
  const app = render(createElement(Keys, { baseUrl: "http://localhost", apiKey: "" }), {
    stdout: stdout as never,
    stdin: stdin as never,
    debug: true,
    patchConsole: false,
  });
  try {
    for (let i = 0; i < 100 && !/[✓✗]|No data/.test(frames); i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
  } finally {
    app.unmount();
  }
  // Every frame repeats the table, so keep each row once.
  const lines = stripVTControlCharacters(frames).replace(/ +/g, " ").split("\n");
  const rows = new Set(lines.filter((line) => /[✓✗]/.test(line)).map((line) => line.trim()));
  assert.deepEqual([...rows].sort(), [
    `live-key ${live.rawKey.slice(0, 12)}*** ✓`,
    `revoked-key ${revoked.rawKey.slice(0, 12)}*** ✗`,
  ]);
});
