/**
 * @param {string[]} argv
 */
export function parseCliArgs(argv) {
  const args = [...argv];
  let configPath;
  let cwd = process.cwd();
  let tools;
  let preset;

  while (args.length > 0) {
    if (args[0] === "--config" && args[1]) {
      configPath = args[1];
      args.splice(0, 2);
      continue;
    }
    if (args[0] === "--cwd" && args[1]) {
      cwd = args[1];
      args.splice(0, 2);
      continue;
    }
    if (args[0] === "--tools" && args[1]) {
      tools = args[1]
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      args.splice(0, 2);
      continue;
    }
    if (args[0] === "--preset" && args[1]) {
      preset = args[1];
      args.splice(0, 2);
      continue;
    }
    break;
  }

  return { configPath, cwd, args, tools, preset };
}
