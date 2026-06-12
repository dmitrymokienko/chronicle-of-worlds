#!/usr/bin/env node
import { runGraphCommand } from "./graph.mjs";
import { runIndexCommand } from "./index-cmd.mjs";
import { runInitCommand } from "./init.mjs";
import { parseCliArgs } from "./parse-args.mjs";
import { runQueryCommand } from "./query.mjs";

const { configPath, cwd, args, tools, preset } = parseCliArgs(process.argv.slice(2));
const cliOptions = { configPath, cwd };
const [command, ...rest] = args;

if (!command) {
  printUsage();
  process.exit(1);
}

try {
  switch (command) {
    case "graph":
      runGraphCommand(cliOptions);
      break;
    case "index":
      runIndexCommand(cliOptions);
      break;
    case "query":
      runQueryCommand(rest, cliOptions);
      break;
    case "init":
      runInitCommand({ ...cliOptions, tools, preset });
      break;
    default:
      console.error(`Unknown command: ${command}`);
      printUsage();
      process.exit(1);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}

function printUsage() {
  console.error("Usage: chronicle <command> [options]");
  console.error("");
  console.error("Commands:");
  console.error("  graph              Generate call graph");
  console.error("  index              Generate agent navigation index");
  console.error("  query <sub> [args] Query artifacts (symbol|impact|slice|file)");
  console.error("  init               Create chronicle.config.json and tool integrations");
  console.error("");
  console.error("Options:");
  console.error("  --config <path>    Path to chronicle.config.json");
  console.error("  --cwd <path>       Project root directory");
  console.error("  --preset <name>    Slice preset: fsd-monorepo (default) | fsd-solo  [init only]");
  console.error("  --tools <list>     Comma-separated tools: cursor,claude,codex,kimi  [init only]");
}
