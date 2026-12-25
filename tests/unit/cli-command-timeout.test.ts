import test from "node:test";
import assert from "node:assert/strict";
import { Readable } from "node:stream";
import type { Command } from "commander";
import { createProgram } from "../../bin/cli/program.mjs";

/** Path of every subcommand that has its own --timeout. */
function timeoutCommands(command: Command, path: string[] = []): string[] {
  return command.commands.flatMap((sub) => {
    const name = [...path, sub.name()];
    const own = sub.options.some((option) => option.long === "--timeout") ? [name.join(" ")] : [];
    return [...own, ...timeoutCommands(sub, name)];
  });
}

/** Run the subcommand and return the timeout that its action gets. */
async function timeoutOf(name: string, typed: string[], before: string[] = []) {
  const program = createProgram();
  const path = name.split(" ");
  const command = path.reduce<Command>(
    (parent, part) => parent.commands.find((sub) => sub.name() === part) as Command,
    program
  );
  const received: unknown[] = [];
  command.action((...args: unknown[]) => {
    received.push((args.at(-2) as { timeout?: unknown }).timeout);
  });
  const args = command.registeredArguments.map(() => "x");
  const required = command.options.filter((option) => option.mandatory && !option.defaultValue);
  const options = required.flatMap((option) => [option.long as string, "x"]);
  await program.parseAsync([...before, ...path, ...args, ...options, ...typed], { from: "user" });
  assert.equal(received.length, 1, `${name} did not run`);
  return received[0];
}

const names = timeoutCommands(createProgram());

test("a command with its own --timeout gets the value that was typed", async () => {
  for (const name of ["a2a invoke", "batches wait", "logs", "oauth start", "skills execute"]) {
    assert.ok(names.includes(name), `${name} not found`);
  }
  const wrong: string[] = [];
  for (const name of names) {
    for (const ms of ["1", "5000", "2147483647"]) {
      const received = await timeoutOf(name, ["--timeout", ms]);
      // logs reads its option as text; the others count with a number.
      const expected = name === "logs" ? ms : Number(ms);
      if (received !== expected) wrong.push(`${name} --timeout ${ms} gets ${received}`);
    }
  }
  assert.deepEqual(wrong, []);
});

test("a command keeps its own default when no usable --timeout was typed", async () => {
  assert.equal(await timeoutOf("batches wait", []), 3_600_000);
  for (const typed of ["0", "-5", "5m", "1.5", "", "2147483648"]) {
    assert.equal(await timeoutOf("batches wait", [`--timeout=${typed}`]), 3_600_000, typed);
  }
});

test("the global --timeout still works before and after a command without its own", async () => {
  assert.equal(await timeoutOf("batches wait", [], ["--timeout", "5000"]), 5000);
  const program = createProgram();
  const cost = program.commands.find((sub) => sub.name() === "cost") as Command;
  let seen: { own: unknown; global: unknown } | undefined;
  cost.action((opts, command) => {
    seen = { own: opts.timeout, global: command.optsWithGlobals().timeout };
  });
  await program.parseAsync(["cost", "--timeout", "5000"], { from: "user" });
  assert.deepEqual(seen, { own: undefined, global: "5000" });
});

test("a short --timeout does not cut the token exchange of a sign-in", async (t) => {
  const stdin = Object.getOwnPropertyDescriptor(process, "stdin") as PropertyDescriptor;
  t.after(() => Object.defineProperty(process, "stdin", stdin));
  const pasted = Readable.from(["code#state\n"]);
  Object.defineProperty(process, "stdin", { value: pasted, configurable: true });
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const cut: Array<boolean | undefined> = [];
  t.mock.method(globalThis, "fetch", async (url: string | URL | Request, init?: RequestInit) => {
    if (String(url).endsWith("/api/oauth/claude/exchange")) {
      t.mock.timers.tick(299_999);
      cut.push(init?.signal?.aborted);
    }
    return Response.json({ authUrl: "https://example.com/authorize", connection: { id: "c1" } });
  });
  const args = ["oauth", "start", "--provider", "claude-code", "--no-browser", "--timeout", "2000"];
  await createProgram().parseAsync(args, { from: "user" });
  assert.deepEqual(cut, [false]);
});
