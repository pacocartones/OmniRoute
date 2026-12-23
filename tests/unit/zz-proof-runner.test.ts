import { spawn } from "node:child_process";
import test from "node:test";
const base = "e99a6fae25ffbd569cd5c4b1e213f31186980d7e";
const env: NodeJS.ProcessEnv = { ...process.env, BASE_REF: base, PR_BASE_SHA: base, OMNIROUTE_GATE_MODE: "pr" };
delete env.NODE_TEST_CONTEXT;
delete env.NODE_OPTIONS;
function run(name: string, cmd: string, args: string[]) {
  return new Promise<number>((done) => {
    let out = "";
    const child = spawn(cmd, args, { env });
    child.stdout.on("data", (d) => (out += d));
    child.stderr.on("data", (d) => (out += d));
    child.on("close", (code) => {
      process.stdout.write(`\n#### ${name} exit=${code}\n${out.slice(-9000)}\n`);
      done(code ?? 1);
    });
  });
}
const vitest = (f: string[]) => ["--no-install", "vitest", "run", "--config", "vitest.config.ts", ...f];
for (const file of ["tests/unit/ui/codex-reasoning-effort-label.test.tsx", "tests/unit/ui/agent-card-reset-message.test.tsx", "tests/unit/ui/api-manager-badges-i18n.test.tsx", "tests/unit/ui/log-export-destination-i18n.test.tsx", "tests/unit/ui/conversations-i18n.test.tsx"]) {
  test(`new ${file}`, async () => {
    let failed = 0;
    for (let i = 0; i < 10; i += 2) {
      const codes = await Promise.all([1, 2].map((n) => run(`repeat ${i + n} ${file}`, "npx", vitest([file]))));
      failed += codes.filter(Boolean).length;
    }
    console.log(`#### REPEATS ${file} failed=${failed} of 10`);
    if (failed) throw new Error(`${file} failed ${failed} of 10`);
  });
}
const gates: string[][] = [];
for (const args of gates) {
  test(`gate ${args.join(" ")}`, async () => {
    if (await run(args.join(" "), args[0], args.slice(1))) throw new Error("failed");
  });
}
