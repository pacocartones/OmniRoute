import { Command, Option } from "commander";
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { registerCommands } from "./commands/registry.mjs";
import { t } from "./i18n.mjs";
// Startup plugin hook (#21056), exported here so bin/omniroute.mjs loads it in one import.
export { loadCliPlugins } from "./plugins.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, "..", "..", "package.json"), "utf8"));

/** setTimeout cannot wait longer than this; it fires at once instead. */
const MAX_TIMEOUT_MS = 2_147_483_647;

/**
 * Commander gives `--timeout` to the global option, also when the subcommand has its own.
 * Hand the typed value to that option; anything but whole milliseconds keeps its default.
 */
function passTimeoutToCommand(program, command) {
  const own = command.options.find((option) => option.long === "--timeout");
  if (!own || program.getOptionValueSource("timeout") !== "cli") return;
  const typed = program.getOptionValue("timeout");
  if (!/^\d+$/.test(typed) || Number(typed) < 1 || Number(typed) > MAX_TIMEOUT_MS) return;
  command.setOptionValueWithSource("timeout", own.parseArg ? own.parseArg(typed) : typed, "cli");
}

export function createProgram({ operatorAgyEnv } = {}) {
  const program = new Command();

  program
    .name("omniroute")
    .description(t("program.description"))
    .version(pkg.version, "-v, --version", t("program.version"))
    .addOption(
      new Option("--output <format>", t("program.output"))
        .choices(["table", "json", "jsonl", "csv"])
        .default("table")
    )
    .addOption(new Option("-q, --quiet", t("program.quiet")))
    .addOption(new Option("--no-color", t("program.no_color")))
    .addOption(new Option("--timeout <ms>", t("program.timeout")).default("30000"))
    .addOption(new Option("--api-key <key>", t("program.api_key")).env("OMNIROUTE_API_KEY"))
    .addOption(new Option("--base-url <url>", t("program.base_url")).env("OMNIROUTE_BASE_URL"))
    .addOption(
      new Option(
        "--context <name>",
        t("program.context") || "Server context/profile to use for this command"
      ).env("OMNIROUTE_CONTEXT")
    )
    .addOption(new Option("--lang <code>", t("program.lang")))
    .showHelpAfterError(true)
    .hook("preAction", passTimeoutToCommand)
    .exitOverride();

  registerCommands(program, { operatorAgyEnv });
  return program;
}
