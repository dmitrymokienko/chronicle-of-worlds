import { loadConfig } from "../config/load-config.mjs";
import { generateIndex } from "../core/agent-index/generate.mjs";

/**
 * @param {{ configPath?: string, cwd?: string }} options
 */
export function runIndexCommand(options = {}) {
  const { config, rootDir } = loadConfig(options);
  const result = generateIndex({ config, rootDir });
  console.log("Agent index generation complete.");
  return result;
}
