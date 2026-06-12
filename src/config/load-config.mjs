import fs from "node:fs";
import path from "node:path";
import { getDefaultConfig } from "./defaults.mjs";
import { formatValidationMessages, validateConfig } from "./validate-config.mjs";

const CONFIG_FILENAME = "chronicle.config.json";

/**
 * @param {string} [startDir]
 * @returns {{ configPath: string | null, configDir: string }}
 */
export function findConfigPath(startDir = process.cwd()) {
  let dir = path.resolve(startDir);
  const root = path.parse(dir).root;

  while (true) {
    const candidate = path.join(dir, CONFIG_FILENAME);
    if (fs.existsSync(candidate)) {
      return { configPath: candidate, configDir: dir };
    }
    if (dir === root) break;
    dir = path.dirname(dir);
  }

  return { configPath: null, configDir: path.resolve(startDir) };
}

/**
 * @param {Partial<import('./defaults.mjs').TChronicleConfig>} overrides
 * @returns {import('./defaults.mjs').TChronicleConfig}
 */
function mergeConfig(overrides) {
  const defaults = getDefaultConfig();
  return {
    workspaces: overrides.workspaces ?? defaults.workspaces,
    exclude: overrides.exclude ?? defaults.exclude,
    slice: { ...defaults.slice, ...overrides.slice },
    imports: { ...defaults.imports, ...overrides.imports },
    framework: { ...defaults.framework, ...overrides.framework },
    outputs: { ...defaults.outputs, ...overrides.outputs },
    query: { ...defaults.query, ...overrides.query },
  };
}

/**
 * @param {{ configPath?: string, cwd?: string, strict?: boolean }} [options]
 * @returns {{ config: import('./defaults.mjs').TChronicleConfig, rootDir: string, configPath: string | null }}
 */
export function loadConfig(options = {}) {
  const cwd = path.resolve(options.cwd ?? process.cwd());

  let configPath = options.configPath ? path.resolve(options.configPath) : null;
  let rootDir = cwd;

  if (!configPath) {
    const found = findConfigPath(cwd);
    configPath = found.configPath;
    rootDir = found.configDir;
  } else {
    rootDir = path.dirname(configPath);
  }

  if (!configPath || !fs.existsSync(configPath)) {
    return { config: getDefaultConfig(), rootDir: cwd, configPath: null };
  }

  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(configPath, "utf-8"));
  } catch (err) {
    throw new Error(`chronicle: failed to parse ${configPath}: ${err.message}`);
  }

  const validation = validateConfig(raw);

  for (const warning of validation.warnings) {
    console.warn(`chronicle config: ${warning}`);
  }

  if (validation.errors.length > 0) {
    const message = formatValidationMessages(validation);
    throw new Error(`Invalid chronicle.config.json:\n${message}`);
  }

  return { config: mergeConfig(raw), rootDir, configPath };
}
