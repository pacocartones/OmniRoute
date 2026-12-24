import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

// Proof only: the file runs twice with one explicit DATA_DIR, so a second run sees what the first left.
test("cli-webhooks-api-shape keeps out of an explicit DATA_DIR", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "proof-r27-"));
  const env: Record<string, string | undefined> = { ...process.env, DATA_DIR: dir };
  delete env.NODE_TEST_CONTEXT;
  const args = ["--import", "tsx/esm", "--import", "./open-sse/utils/setupPolyfill.ts"];
  args.push("--import", "./tests/_setup/isolateDataDir.ts", "--test", "--test-force-exit");
  args.push("tests/unit/cli-webhooks-api-shape.test.ts");
  const runs = [1, 2].map(() => spawnSync(process.execPath, args, { env, encoding: "utf8" }));
  const left = fs.readdirSync(dir).filter((name) => name.startsWith("storage.sqlite"));
  fs.rmSync(dir, { recursive: true, force: true });
  assert.equal(runs[0].status, 0, runs[0].stdout + runs[0].stderr);
  assert.equal(runs[1].status, 0, `second run: ${runs[1].stdout}${runs[1].stderr}`);
  assert.deepEqual(left, []);
});
