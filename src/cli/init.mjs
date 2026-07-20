import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEMPLATES_DIR = path.join(PACKAGE_ROOT, "templates");

const ALL_TOOLS = ["cursor", "claude", "codex", "kimi"];
const ALL_PRESETS = ["fsd-monorepo", "fsd-solo"];
const GITIGNORE_MARKER = "# chronicle-of-worlds (generated artifacts)";

/**
 * @param {string} value
 * @returns {string[]}
 */
function splitCsv(value) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

/**
 * @param {string} flag
 * @param {string[]} args
 * @returns {string}
 */
function takeFlagValue(flag, args) {
  const value = args.shift();
  if (value === undefined) {
    throw new Error(`Missing value for ${flag}`);
  }
  return value;
}

/**
 * Parse tokens that follow the `init` command (in original order).
 * Supports `--flag value` and `--flag=value` forms.
 * @param {string[]} commandArgs
 * @returns {{ force: boolean, gitignore: boolean, tools?: string[], preset?: string, workspacePrefixes?: string[] }}
 */
export function parseInitArgv(commandArgs) {
  /** @type {{ force: boolean, gitignore: boolean, tools?: string[], preset?: string, workspacePrefixes?: string[] }} */
  const result = { force: false, gitignore: true };
  const args = [...commandArgs];

  while (args.length > 0) {
    const token = /** @type {string} */ (args.shift());
    const eqIndex = token.indexOf("=");
    const flag = eqIndex === -1 ? token : token.slice(0, eqIndex);
    const inlineValue = eqIndex === -1 ? undefined : token.slice(eqIndex + 1);
    /** @returns {string} */
    const readValue = () => inlineValue ?? takeFlagValue(flag, args);

    if (flag === "--force") {
      result.force = true;
      continue;
    }
    if (flag === "--no-gitignore") {
      result.gitignore = false;
      continue;
    }
    if (flag === "--tools") {
      result.tools = splitCsv(readValue());
      continue;
    }
    if (flag === "--preset") {
      result.preset = readValue();
      continue;
    }
    if (flag === "--workspace-prefixes") {
      result.workspacePrefixes = splitCsv(readValue());
      continue;
    }
    throw new Error(`Unknown init option: ${token}`);
  }

  return result;
}

/**
 * @param {string} preset
 * @param {string[]} tools
 */
function validateInitOptions(preset, tools) {
  if (!ALL_PRESETS.includes(preset)) {
    throw new Error(`Unknown preset: "${preset}". Valid presets: ${ALL_PRESETS.join(", ")}`);
  }
  const unknownTools = tools.filter((tool) => !ALL_TOOLS.includes(tool));
  if (unknownTools.length > 0) {
    throw new Error(`Unknown tool(s): ${unknownTools.join(", ")}. Valid tools: ${ALL_TOOLS.join(", ")}`);
  }
}

/**
 * Idempotently append generated artifact paths to <rootDir>/.gitignore
 * under a marked block. Creates .gitignore when missing.
 * @param {string} rootDir
 * @param {{ graph: string, index: string }} outputs
 */
export function updateGitignore(rootDir, outputs) {
  const relPaths = [outputs.graph, outputs.index].map((output) =>
    path.relative(rootDir, path.resolve(rootDir, output)).split(path.sep).join("/"),
  );
  const gitignorePath = path.join(rootDir, ".gitignore");
  const existing = fs.existsSync(gitignorePath) ? fs.readFileSync(gitignorePath, "utf-8") : "";
  const existingLines = new Set(existing.split(/\r?\n/).map((line) => line.trim()));
  const missing = relPaths.filter((relPath) => !existingLines.has(relPath));

  if (missing.length === 0) {
    console.log("  [gitignore] .gitignore already up to date");
    return { updated: false, paths: relPaths };
  }

  const blockLines = [];
  if (!existing.includes(GITIGNORE_MARKER)) {
    blockLines.push(GITIGNORE_MARKER);
  }
  blockLines.push(...missing);

  let prefix = "";
  if (existing.length > 0 && !existing.endsWith("\n")) {
    prefix = "\n";
  }
  if (existing.length > 0 && blockLines[0] === GITIGNORE_MARKER) {
    prefix += "\n";
  }
  fs.appendFileSync(gitignorePath, `${prefix}${blockLines.join("\n")}\n`, "utf-8");
  console.log(`  [gitignore] added to .gitignore: ${missing.join(", ")}`);
  return { updated: true, paths: relPaths };
}

/**
 * Read outputs from an existing config, falling back to template defaults.
 * @param {string} configPath
 * @param {string} preset
 * @returns {{ graph: string, index: string }}
 */
function resolveOutputs(configPath, preset) {
  const defaults = buildConfigTemplate(/** @type {"fsd-monorepo"|"fsd-solo"} */ (preset)).outputs;
  if (!fs.existsSync(configPath)) return defaults;
  try {
    const parsed = JSON.parse(fs.readFileSync(configPath, "utf-8"));
    return {
      graph: typeof parsed?.outputs?.graph === "string" ? parsed.outputs.graph : defaults.graph,
      index: typeof parsed?.outputs?.index === "string" ? parsed.outputs.index : defaults.index,
    };
  } catch {
    return defaults;
  }
}

/** @param {"fsd-monorepo"|"fsd-solo"} preset */
function buildConfigTemplate(preset) {
  const isSolo = preset === "fsd-solo";
  return {
    $schema: "./node_modules/chronicle-of-worlds/schema/chronicle.config.schema.json",
    workspaces: isSolo
      ? [{ root: "src", src: "." }]
      : [
          { root: "apps", src: "src" },
          { root: "packages", src: "src" },
        ],
    slice: { preset, apps: [] },
    imports: { workspacePrefixes: [], aliasPrefixes: ["~/"] },
    framework: { serverFnCallee: "createServerFn", routeCallee: "createFileRoute" },
    outputs: {
      graph: ".chronicle/analyze-impact/graph.json",
      index: ".chronicle/agent-navigation/index.json",
    },
    query: { artifactRoots: [".chronicle"] },
  };
}

/**
 * @param {string} src
 * @param {string} dest
 * @param {{ skipFiles?: Set<string>, force?: boolean }} [options]
 */
function copyDir(src, dest, options = {}) {
  const skipFiles = options.skipFiles ?? new Set();
  const force = options.force ?? false;
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipFiles.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, options);
    } else if (force || !fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Read JSON config file; on parse failure back up the broken file and return {}.
 * @param {string} filePath
 * @returns {Record<string, unknown>}
 */
function readJsonOrBackup(filePath) {
  if (!fs.existsSync(filePath)) return {};
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf-8"));
  } catch {
    const backupPath = `${filePath}.bak`;
    fs.copyFileSync(filePath, backupPath);
    console.log(`  [warn] backed up invalid JSON to ${backupPath}`);
    return {};
  }
}

/**
 * Shared MCP server entry used by cursor/claude/codex adapters.
 * @param {string} configPath Absolute path to chronicle.config.json
 */
function chronicleMcpServerEntry(configPath) {
  return {
    type: "stdio",
    command: "npx",
    args: ["chronicle-mcp"],
    env: { CHRONICLE_CONFIG: configPath },
  };
}

/**
 * @param {string} cwd
 */
function writeKimiPluginManifest(cwd) {
  const pluginDir = path.join(cwd, ".kimi", "plugins", "chronicle-of-worlds");
  fs.mkdirSync(pluginDir, { recursive: true });

  const bridgeRel = path
    .relative(pluginDir, path.join(PACKAGE_ROOT, "src", "cli", "kimi-bridge.mjs"))
    .split(path.sep)
    .join("/");

  const filterProps = {
    file: { type: "string", description: "Optional: filter by declaration file path" },
    slice_id: { type: "string", description: "Optional: filter by FSD slice id" },
    app: { type: "string", description: "Optional: filter by app/package prefix" },
  };

  const manifest = {
    name: "chronicle-of-worlds",
    version: "1.0.0",
    description: "Symbol lookup, impact analysis, slice and file dependency queries via chronicle-of-worlds.",
    tools: [
      {
        name: "query_symbol",
        description: "Find an exported symbol in the agent navigation index.",
        command: ["node", bridgeRel, "symbol"],
        parameters: {
          type: "object",
          properties: {
            name: { type: "string", description: "Symbol name to look up" },
            ...filterProps,
          },
          required: ["name"],
        },
      },
      {
        name: "query_impact",
        description: "Analyze blast radius (callers and dependents) for a symbol.",
        command: ["node", bridgeRel, "impact"],
        parameters: {
          type: "object",
          properties: {
            name: { type: "string", description: "Symbol name to analyze" },
            ...filterProps,
          },
          required: ["name"],
        },
      },
      {
        name: "query_slice",
        description: "Show slice metadata and exported symbols for an FSD slice.",
        command: ["node", bridgeRel, "slice"],
        parameters: {
          type: "object",
          properties: {
            slice_id: {
              type: "string",
              description: "Slice identifier, e.g. platform/entities/auth",
            },
          },
          required: ["slice_id"],
        },
      },
      {
        name: "query_file",
        description: "Show reverse dependencies and declarations for a file path.",
        command: ["node", bridgeRel, "file"],
        parameters: {
          type: "object",
          properties: {
            path: { type: "string", description: "Relative file path" },
          },
          required: ["path"],
        },
      },
    ],
  };

  const manifestPath = path.join(pluginDir, "plugin.json");
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf-8");
  return manifestPath;
}

/**
 * Write tool-specific MCP/config files and skill templates.
 * @param {string} cwd
 * @param {string[]} tools
 * @param {{ force?: boolean }} [options]
 */
function writeToolAdapters(cwd, tools, options = {}) {
  const force = options.force ?? false;
  const configPath = path.join(cwd, "chronicle.config.json");
  const skillsSrc = path.join(TEMPLATES_DIR, "skills");
  const skipArtifacts = new Set(["graph.json", "index.json"]);

  for (const tool of tools) {
    if (tool === "cursor") {
      const mcpPath = path.join(cwd, ".cursor", "mcp.json");
      const mcpJson = readJsonOrBackup(mcpPath);
      mcpJson.mcpServers = mcpJson.mcpServers ?? {};
      mcpJson.mcpServers.chronicle = chronicleMcpServerEntry(configPath);
      fs.mkdirSync(path.dirname(mcpPath), { recursive: true });
      fs.writeFileSync(mcpPath, `${JSON.stringify(mcpJson, null, 2)}\n`, "utf-8");
      copyDir(skillsSrc, path.join(cwd, ".cursor", "skills"), { skipFiles: skipArtifacts, force });
      console.log(`  [cursor] .cursor/mcp.json updated, skills copied`);
    }

    if (tool === "claude") {
      const mcpPath = path.join(cwd, ".mcp.json");
      const mcpJson = readJsonOrBackup(mcpPath);
      mcpJson.mcpServers = mcpJson.mcpServers ?? {};
      mcpJson.mcpServers.chronicle = chronicleMcpServerEntry(configPath);
      fs.writeFileSync(mcpPath, `${JSON.stringify(mcpJson, null, 2)}\n`, "utf-8");
      copyDir(skillsSrc, path.join(cwd, ".claude", "skills"), { skipFiles: skipArtifacts, force });
      console.log(`  [claude] .mcp.json updated, skills copied to .claude/skills`);
    }

    if (tool === "codex") {
      const codexDir = path.join(cwd, ".codex");
      fs.mkdirSync(codexDir, { recursive: true });
      const tomlPath = path.join(codexDir, "config.toml");
      const tomlEntry = [
        "",
        "[mcp_servers.chronicle]",
        'command = "npx"',
        'args = ["chronicle-mcp"]',
        "[mcp_servers.chronicle.env]",
        `CHRONICLE_CONFIG = ${JSON.stringify(configPath)}`,
        "",
      ].join("\n");
      if (fs.existsSync(tomlPath)) {
        const existing = fs.readFileSync(tomlPath, "utf-8");
        if (!existing.includes("[mcp_servers.chronicle]")) {
          fs.appendFileSync(tomlPath, tomlEntry, "utf-8");
        }
      } else {
        fs.writeFileSync(tomlPath, tomlEntry.trimStart(), "utf-8");
      }
      copyDir(skillsSrc, path.join(cwd, ".codex", "skills"), { skipFiles: skipArtifacts, force });
      console.log(`  [codex] .codex/config.toml updated, skills copied`);
    }

    if (tool === "kimi") {
      copyDir(skillsSrc, path.join(cwd, ".kimi", "skills"), { skipFiles: skipArtifacts, force });
      const manifestPath = writeKimiPluginManifest(cwd);
      console.log(`  [kimi] skills copied, plugin manifest: ${path.relative(cwd, manifestPath)}`);
    }
  }
}

/**
 * @param {string[]} commandArgs Tokens after the `init` command, in original order.
 * @param {{ cwd?: string, configPath?: string }} [options]
 */
export function runInitCommand(commandArgs, options = {}) {
  const flags = parseInitArgv(commandArgs);
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const preset = flags.preset ?? "fsd-monorepo";
  const tools = flags.tools ?? ["cursor", "kimi"];
  validateInitOptions(preset, tools);
  const configPath = path.join(cwd, "chronicle.config.json");

  let outputs;
  if (fs.existsSync(configPath) && !flags.force) {
    console.log(`Config already exists: ${configPath}`);
    outputs = resolveOutputs(configPath, preset);
  } else {
    const cfg = buildConfigTemplate(/** @type {"fsd-monorepo"|"fsd-solo"} */ (preset));
    if (flags.workspacePrefixes) {
      cfg.imports.workspacePrefixes = flags.workspacePrefixes;
    }
    fs.writeFileSync(configPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf-8");
    console.log(`Created ${configPath} (preset: ${preset})`);
    outputs = cfg.outputs;
  }

  console.log("Setting up tool integrations:");
  writeToolAdapters(cwd, tools, { force: flags.force });

  if (flags.gitignore) {
    updateGitignore(cwd, outputs);
  } else {
    console.log("  [gitignore] skipped (--no-gitignore)");
  }

  return { configPath };
}
