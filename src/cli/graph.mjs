import { loadConfig } from "../config/load-config.mjs";
import { generateGraph } from "../core/call-graph/generate.mjs";

/**
 * @param {{ configPath?: string, cwd?: string }} options
 */
export function runGraphCommand(options = {}) {
  const { config, rootDir } = loadConfig(options);
  const result = generateGraph({ config, rootDir });
  console.log("Graph generation complete.");
  return result;
}
