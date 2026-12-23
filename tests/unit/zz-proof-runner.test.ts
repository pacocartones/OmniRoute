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
    for (let i = 0; i < 2; i += 2) {
      const codes = await Promise.all([1, 2].map((n) => run(`repeat ${i + n} ${file}`, "npx", vitest([file]))));
      failed += codes.filter(Boolean).length;
    }
    console.log(`#### REPEATS ${file} failed=${failed} of 2`);
    if (failed) throw new Error(`${file} failed ${failed} of 2`);
  });
}
const gates: string[][] = [["npx", "--no-install", "vitest", "run", "--config", "vitest.config.ts", "tests/unit/ui/codex-tool-card-model-catalog.test.tsx", "tests/unit/ui/codex-tool-card-wire-api-default.test.tsx", "tests/unit/ui/ToolDetailClient.test.tsx", "tests/unit/ui/agent-card.test.tsx", "tests/unit/ui/agent-card-risk-modal.test.tsx", "tests/unit/ui/api-manager-token-totals.test.tsx", "tests/unit/ui/api-manager-loading-status-12066.test.tsx", "tests/unit/ui/api-key-create-name-validation.test.tsx", "tests/unit/ui/native-dialogs-confirm-flows-19066.test.tsx", "tests/unit/key-templates-interaction.test.tsx", "tests/unit/ui/log-export-bigquery-form-validation.test.tsx", "tests/unit/ui/conversations-request-race.test.tsx"], ["node", "scripts/i18n/check-key-completeness.mjs", "--mode=pr"], ["node", "scripts/i18n/check-ui-value-drift.mjs", "--mode=pr"], ["node", "scripts/i18n/check-ui-keys-coverage.mjs"], ["node", "scripts/i18n/check-ui-icu.mjs"], ["node", "scripts/i18n/check-glossary-consistency.mjs"], ["node", "scripts/check/check-pr-derived-paths.mjs"], ["node", "scripts/check/check-changelog-integrity.mjs"], ["npx", "--no-install", "eslint", "--suppressions-location", "config/quality/eslint-suppressions.json", "--pass-on-unpruned-suppressions", "--max-warnings", "0", "src/app/(dashboard)/dashboard/api-manager/ApiManagerPageClient.tsx", "src/app/(dashboard)/dashboard/cli-code/components/CodexToolCard.tsx", "src/app/(dashboard)/dashboard/conversations/page.tsx", "src/app/(dashboard)/dashboard/log-export/components/DestinationFormModal.tsx", "src/app/(dashboard)/dashboard/tools/agent-bridge/components/AgentCard.tsx", "tests/unit/ui/agent-card-reset-message.test.tsx", "tests/unit/ui/api-manager-badges-i18n.test.tsx", "tests/unit/ui/codex-reasoning-effort-label.test.tsx", "tests/unit/ui/conversations-i18n.test.tsx", "tests/unit/ui/conversations-request-race.test.tsx", "tests/unit/ui/log-export-destination-i18n.test.tsx"], ["npx", "--no-install", "prettier", "--check", "changelog.d/fixes/PENDING-agent-bridge-restore-message.md", "changelog.d/fixes/PENDING-api-key-badges-i18n.md", "changelog.d/fixes/PENDING-codex-reasoning-effort-label.md", "changelog.d/fixes/PENDING-conversations-page-i18n.md", "changelog.d/fixes/PENDING-log-export-dialog-i18n.md", "src/app/(dashboard)/dashboard/api-manager/ApiManagerPageClient.tsx", "src/app/(dashboard)/dashboard/cli-code/components/CodexToolCard.tsx", "src/app/(dashboard)/dashboard/conversations/page.tsx", "src/app/(dashboard)/dashboard/log-export/components/DestinationFormModal.tsx", "src/app/(dashboard)/dashboard/tools/agent-bridge/components/AgentCard.tsx", "src/i18n/messages/en.json", "tests/unit/ui/agent-card-reset-message.test.tsx", "tests/unit/ui/api-manager-badges-i18n.test.tsx", "tests/unit/ui/codex-reasoning-effort-label.test.tsx", "tests/unit/ui/conversations-i18n.test.tsx", "tests/unit/ui/conversations-request-race.test.tsx", "tests/unit/ui/log-export-destination-i18n.test.tsx"], ["npm", "run", "check:dashboard-typecheck"]];
for (const args of gates) {
  test(`gate ${args.join(" ")}`, async () => {
    if (await run(args.join(" "), args[0], args.slice(1))) throw new Error("failed");
  });
}
