#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { runGraphCommand } from "./graph.mjs";
import { runIndexCommand } from "./index-cmd.mjs";
import { runInitCommand } from "./init.mjs";
import { parseCliArgs } from "./parse-args.mjs";
import { runQueryCommand } from "./query.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");

const USAGE = `Usage: chronicle [global options] <command> [command args]

Commands:
  graph               Generate call graph
  index               Generate agent navigation index
  query <sub> <arg>   Query artifacts (symbol|impact|slice|file)
  init                Create chronicle.config.json and tool integrations

Global options (accepted before or after the command):
  --config <path>     Path to chronicle.config.json
  --cwd <path>        Project root directory
  -h, --help          Show this help and exit
  -v, --version       Print version and exit

Command options:
  init:
    --preset <name>              Slice preset: fsd-monorepo (default) | fsd-solo
    --tools <list>               Comma-separated: cursor,claude,codex,kimi
    --workspace-prefixes <list>  Comma-separated import prefixes
    --force                      Overwrite existing config and skill templates
    --no-gitignore               Do not append artifact paths to .gitignore
  query symbol|impact:
    --file <path>     Filter by declaration file
    --slice <sliceId> Filter by slice id
    --app <name>      Filter by app/package prefix
`;

function readPackageVersion() {
  const pkg = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf-8"));
  return pkg.version;
}

/** @param {NodeJS.WritableStream} stream */
function printUsage(stream) {
  stream.write(USAGE);
}

let cli;
try {
  cli = parseCliArgs(process.argv.slice(2));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  printUsage(process.stderr);
  process.exit(1);
}

const { command, commandArgs, configPath, cwd, help, version } = cli;
const cliOptions = { configPath, cwd };

if (help) {
  printUsage(process.stdout);
  process.exit(0);
}

if (version) {
  console.log(readPackageVersion());
  process.exit(0);
}

if (!command) {
  printUsage(process.stderr);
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
      runQueryCommand(commandArgs, cliOptions);
      break;
    case "init":
      runInitCommand(commandArgs, cliOptions);
      break;
    default:
      console.error(`Unknown command: ${command}`);
      printUsage(process.stderr);
      process.exit(1);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
