import { loadConfig } from "../config/load-config.mjs";
import { queryFile, queryImpact, querySlice, querySymbol } from "../query/query-engine.mjs";
import { parseQueryArgv } from "../query/query-filters.mjs";

const KNOWN_COMMANDS = new Set(["symbol", "impact", "slice", "file"]);

/**
 * @param {string[]} args
 * @param {{ configPath?: string, cwd?: string }} options
 */
export function runQueryCommand(args, options = {}) {
  const { positional, filters } = parseQueryArgv(args);
  const [command, ...rest] = positional;

  if (!command) {
    printQueryUsage();
    process.exit(1);
  }

  if (!KNOWN_COMMANDS.has(command)) {
    console.error(`Unknown query command: ${command}`);
    printQueryUsage();
    process.exit(1);
  }

  if (rest.length === 0) {
    console.error(`Missing argument: chronicle query ${command} requires exactly one <arg>`);
    printQueryUsage();
    process.exit(1);
  }

  if (rest.length > 1) {
    console.error(`Unexpected extra arguments: ${rest.slice(1).join(" ")}`);
    printQueryUsage();
    process.exit(1);
  }

  const arg = rest[0];

  let config;
  let rootDir;

  try {
    ({ config, rootDir } = loadConfig(options));
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  let result;
  switch (command) {
    case "symbol":
      result = querySymbol(config, rootDir, arg, filters);
      break;
    case "impact":
      result = queryImpact(config, rootDir, arg, filters);
      break;
    case "slice":
      result = querySlice(config, rootDir, arg);
      break;
    case "file":
      result = queryFile(config, rootDir, arg);
      break;
  }

  console.log(JSON.stringify(result, null, 2));
  if (result?.error) {
    process.exitCode = 1;
  }
  return result;
}

function printQueryUsage() {
  console.error("Usage: chronicle query <command> <arg> [options]");
  console.error("");
  console.error("Commands:");
  console.error("  symbol <name>     Find symbol in agent index");
  console.error("  impact <name>     Find blast radius (callers + dependents)");
  console.error("  slice <sliceId>   Show slice info");
  console.error("  file <path>       Show reverse dependencies for a file");
  console.error("");
  console.error("Options (symbol, impact):");
  console.error("  --file <path>     Filter by declaration file");
  console.error("  --slice <sliceId> Filter by slice id");
  console.error("  --app <name>      Filter by app/package prefix");
}
