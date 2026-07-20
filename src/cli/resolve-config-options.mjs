import path from "node:path";

/**
 * Shared config resolution for CLI fronts (MCP, kimi-bridge).
 * Priority: --cwd > --config > CHRONICLE_CONFIG > process.cwd().
 *
 * `--config` and `CHRONICLE_CONFIG` keep the full file path (custom names are
 * supported) and are passed to loadConfig as `configPath`.
 *
 * @param {string[]} [argv=process.argv]
 * @param {NodeJS.ProcessEnv} [env=process.env]
 * @returns {{ configPath?: string, cwd: string }}
 */
export function resolveConfigOptions(argv = process.argv, env = process.env) {
  const cwdFlag = argv.indexOf("--cwd");
  if (cwdFlag !== -1 && argv[cwdFlag + 1]) {
    return { cwd: path.resolve(argv[cwdFlag + 1]) };
  }

  const configFlag = argv.indexOf("--config");
  if (configFlag !== -1 && argv[configFlag + 1]) {
    return { configPath: path.resolve(argv[configFlag + 1]), cwd: process.cwd() };
  }

  const envConfig = env.CHRONICLE_CONFIG;
  if (envConfig) {
    return { configPath: path.resolve(envConfig), cwd: process.cwd() };
  }

  return { cwd: process.cwd() };
}
