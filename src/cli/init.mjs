import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const TEMPLATES_DIR = path.join(PACKAGE_ROOT, "templates");

const ALL_TOOLS = ["cursor", "claude", "codex", "kimi"];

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
    slice: { preset, apps: isSolo ? [] : [] },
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
 * @param {Set<string>} [skipFiles]
 */
function copyDir(src, dest, skipFiles = new Set()) {
  if (!fs.existsSync(src)) return;
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (skipFiles.has(entry.name)) continue;
    const srcPath = path.join(src, entry.name);
    const destPath = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDir(srcPath, destPath, skipFiles);
    } else if (!fs.existsSync(destPath)) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

/**
 * Write tool-specific MCP/config files and skill templates.
 * @param {string} cwd
 * @param {string[]} tools
 */
function writeToolAdapters(cwd, tools) {
  const MCP_ENTRY = "npx chronicle-mcp";

  for (const tool of tools) {
    if (tool === "cursor") {
      const mcpPath = path.join(cwd, ".cursor", "mcp.json");
      let mcpJson = {};
      if (fs.existsSync(mcpPath)) {
        try {
          mcpJson = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
        } catch {}
      }
      mcpJson.mcpServers = mcpJson.mcpServers ?? {};
      mcpJson.mcpServers.chronicle = { type: "stdio", command: "npx", args: ["chronicle-mcp"] };
      fs.mkdirSync(path.dirname(mcpPath), { recursive: true });
      fs.writeFileSync(mcpPath, `${JSON.stringify(mcpJson, null, 2)}\n`, "utf-8");
      // skills
      const skillsSrc = path.join(TEMPLATES_DIR, "skills");
      copyDir(skillsSrc, path.join(cwd, ".cursor", "skills"), new Set(["graph.json", "index.json"]));
      console.log(`  [cursor] .cursor/mcp.json updated, skills copied`);
    }

    if (tool === "claude") {
      // Claude Code project-scoped .mcp.json
      const mcpPath = path.join(cwd, ".mcp.json");
      let mcpJson = {};
      if (fs.existsSync(mcpPath)) {
        try {
          mcpJson = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
        } catch {}
      }
      mcpJson.mcpServers = mcpJson.mcpServers ?? {};
      mcpJson.mcpServers.chronicle = {
        type: "stdio",
        command: "npx",
        args: ["chronicle-mcp"],
        env: { CHRONICLE_CONFIG: "${CLAUDE_PROJECT_DIR:-./}/chronicle.config.json" },
      };
      fs.writeFileSync(mcpPath, `${JSON.stringify(mcpJson, null, 2)}\n`, "utf-8");
      // skills for CLAUDE.md style usage
      const skillsSrc = path.join(TEMPLATES_DIR, "skills");
      copyDir(skillsSrc, path.join(cwd, ".claude", "skills"), new Set(["graph.json", "index.json"]));
      console.log(`  [claude] .mcp.json updated, skills copied to .claude/skills`);
    }

    if (tool === "codex") {
      // Codex project-scoped .codex/config.toml
      const codexDir = path.join(cwd, ".codex");
      fs.mkdirSync(codexDir, { recursive: true });
      const tomlPath = path.join(codexDir, "config.toml");
      const tomlEntry = ["", "[mcp_servers.chronicle]", 'command = "npx"', 'args = ["chronicle-mcp"]', ""].join("\n");
      if (fs.existsSync(tomlPath)) {
        const existing = fs.readFileSync(tomlPath, "utf-8");
        if (!existing.includes("[mcp_servers.chronicle]")) {
          fs.appendFileSync(tomlPath, tomlEntry, "utf-8");
        }
      } else {
        fs.writeFileSync(tomlPath, tomlEntry.trimStart(), "utf-8");
      }
      // skills
      const skillsSrc = path.join(TEMPLATES_DIR, "skills");
      copyDir(skillsSrc, path.join(cwd, ".codex", "skills"), new Set(["graph.json", "index.json"]));
      console.log(`  [codex] .codex/config.toml updated, skills copied`);
    }

    if (tool === "kimi") {
      const skillsSrc = path.join(TEMPLATES_DIR, "skills");
      copyDir(skillsSrc, path.join(cwd, ".kimi", "skills"), new Set(["graph.json", "index.json"]));
      console.log(`  [kimi] skills copied to .kimi/skills`);
    }
  }
}

/**
 * @param {{ cwd?: string, force?: boolean, tools?: string[], preset?: "fsd-monorepo"|"fsd-solo", workspacePrefixes?: string[] }} options
 */
export function runInitCommand(options = {}) {
  const cwd = path.resolve(options.cwd ?? process.cwd());
  const preset = options.preset ?? "fsd-monorepo";
  const tools = options.tools ?? ["cursor", "kimi"];
  const configPath = path.join(cwd, "chronicle.config.json");

  if (fs.existsSync(configPath) && !options.force) {
    console.log(`Config already exists: ${configPath}`);
  } else {
    const cfg = buildConfigTemplate(preset);
    if (options.workspacePrefixes) {
      cfg.imports.workspacePrefixes = options.workspacePrefixes;
    }
    fs.writeFileSync(configPath, `${JSON.stringify(cfg, null, 2)}\n`, "utf-8");
    console.log(`Created ${configPath} (preset: ${preset})`);
  }

  console.log("Setting up tool integrations:");
  writeToolAdapters(cwd, tools);

  return { configPath };
}
