/**
 * @typedef {Object} TCliArgs
 * @property {string | undefined} command First positional token.
 * @property {string[]} commandArgs All tokens after the command, in original order
 *   (command-specific flags like --preset/--tools/--file are parsed by the commands themselves).
 * @property {string | undefined} configPath Value of --config.
 * @property {string} cwd Value of --cwd (defaults to process.cwd()).
 * @property {boolean} help --help/-h was passed.
 * @property {boolean} version --version/-v was passed.
 */

/**
 * Parses CLI arguments. Global flags (--config, --cwd, --help/-h, --version/-v)
 * are recognized in ANY position — before or after the command.
 * @param {string[]} argv
 * @returns {TCliArgs}
 */
export function parseCliArgs(argv) {
  /** @type {string | undefined} */
  let command;
  const commandArgs = [];
  let configPath;
  let cwd = process.cwd();
  let help = false;
  let version = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];

    if (arg === "--config" || arg === "--cwd") {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith("-")) {
        throw new Error(`Option ${arg} requires a value`);
      }
      if (arg === "--config") {
        configPath = value;
      } else {
        cwd = value;
      }
      i++;
      continue;
    }
    if (arg === "--help" || arg === "-h") {
      help = true;
      continue;
    }
    if (arg === "--version" || arg === "-v") {
      version = true;
      continue;
    }
    if (command === undefined) {
      command = arg;
    } else {
      commandArgs.push(arg);
    }
  }

  return { command, commandArgs, configPath, cwd, help, version };
}
