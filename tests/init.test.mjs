import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseInitArgv, runInitCommand, updateGitignore } from "../src/cli/init.mjs";

const TEMP_ROOT = path.join(import.meta.dirname, "__temp_init__");

/** @returns {string} */
function makeTempDir() {
  fs.mkdirSync(TEMP_ROOT, { recursive: true });
  return fs.mkdtempSync(path.join(TEMP_ROOT, "case-"));
}

/** @param {string} dir */
function cleanup(dir) {
  fs.rmSync(dir, { recursive: true, force: true });
}

test.after(() => {
  if (fs.existsSync(TEMP_ROOT)) {
    fs.rmSync(TEMP_ROOT, { recursive: true, force: true });
  }
});

test("parseInitArgv: flags after command tokens (quickstart)", () => {
  const flags = parseInitArgv(["--preset", "fsd-solo", "--tools", "claude"]);
  assert.equal(flags.preset, "fsd-solo");
  assert.deepEqual(flags.tools, ["claude"]);
  assert.equal(flags.force, false);
  assert.equal(flags.gitignore, true);
});

test("parseInitArgv: supports = form, force, no-gitignore, workspace-prefixes", () => {
  const flags = parseInitArgv([
    "--preset=fsd-solo",
    "--tools=cursor,kimi",
    "--workspace-prefixes=@acme/,@scope/",
    "--force",
    "--no-gitignore",
  ]);
  assert.equal(flags.preset, "fsd-solo");
  assert.deepEqual(flags.tools, ["cursor", "kimi"]);
  assert.deepEqual(flags.workspacePrefixes, ["@acme/", "@scope/"]);
  assert.equal(flags.force, true);
  assert.equal(flags.gitignore, false);
});

test("parseInitArgv: rejects unknown options and missing values", () => {
  assert.throws(() => parseInitArgv(["--unknown"]), /Unknown init option/);
  assert.throws(() => parseInitArgv(["--preset"]), /Missing value/);
});

test("runInitCommand: quickstart writes fsd-solo config and claude adapter", () => {
  const dir = makeTempDir();
  try {
    runInitCommand(["--preset", "fsd-solo", "--tools", "claude", "--no-gitignore"], { cwd: dir });

    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "chronicle.config.json"), "utf-8"));
    assert.equal(cfg.slice.preset, "fsd-solo");
    assert.deepEqual(cfg.workspaces, [{ root: "src", src: "." }]);

    const mcp = JSON.parse(fs.readFileSync(path.join(dir, ".mcp.json"), "utf-8"));
    assert.equal(mcp.mcpServers.chronicle.env.CHRONICLE_CONFIG, path.join(dir, "chronicle.config.json"));
    assert.ok(fs.existsSync(path.join(dir, ".claude", "skills", "agent-navigation", "SKILL.md")));
  } finally {
    cleanup(dir);
  }
});

test("runInitCommand: defaults to fsd-monorepo + cursor/kimi and writes gitignore", () => {
  const dir = makeTempDir();
  try {
    runInitCommand([], { cwd: dir });

    const cfg = JSON.parse(fs.readFileSync(path.join(dir, "chronicle.config.json"), "utf-8"));
    assert.equal(cfg.slice.preset, "fsd-monorepo");

    assert.ok(fs.existsSync(path.join(dir, ".cursor", "mcp.json")));
    assert.ok(fs.existsSync(path.join(dir, ".kimi", "plugins", "chronicle-of-worlds", "plugin.json")));

    const gitignore = fs.readFileSync(path.join(dir, ".gitignore"), "utf-8");
    assert.match(gitignore, /chronicle-of-worlds \(generated artifacts\)/);
    assert.match(gitignore, /\.chronicle\/analyze-impact\/graph\.json/);
    assert.match(gitignore, /\.chronicle\/agent-navigation\/index\.json/);
  } finally {
    cleanup(dir);
  }
});

test("runInitCommand: rejects unknown preset/tools", () => {
  const dir = makeTempDir();
  try {
    assert.throws(() => runInitCommand(["--preset", "nope"], { cwd: dir }), /Unknown preset/);
    assert.throws(() => runInitCommand(["--tools", "vscode"], { cwd: dir }), /Unknown tool/);
  } finally {
    cleanup(dir);
  }
});

test("runInitCommand: --no-gitignore leaves .gitignore untouched", () => {
  const dir = makeTempDir();
  try {
    runInitCommand(["--tools", "cursor", "--no-gitignore"], { cwd: dir });
    assert.equal(fs.existsSync(path.join(dir, ".gitignore")), false);
  } finally {
    cleanup(dir);
  }
});

test("updateGitignore: idempotent (second call does not duplicate)", () => {
  const dir = makeTempDir();
  try {
    const outputs = {
      graph: ".chronicle/analyze-impact/graph.json",
      index: ".chronicle/agent-navigation/index.json",
    };
    const first = updateGitignore(dir, outputs);
    const second = updateGitignore(dir, outputs);
    assert.equal(first.updated, true);
    assert.equal(second.updated, false);

    const content = fs.readFileSync(path.join(dir, ".gitignore"), "utf-8");
    const markerCount = content.split("chronicle-of-worlds (generated artifacts)").length - 1;
    assert.equal(markerCount, 1);
    assert.equal(content.split(".chronicle/analyze-impact/graph.json").length - 1, 1);
  } finally {
    cleanup(dir);
  }
});

test("runInitCommand: backs up invalid mcp.json before rewrite", () => {
  const dir = makeTempDir();
  try {
    const mcpPath = path.join(dir, ".cursor", "mcp.json");
    fs.mkdirSync(path.dirname(mcpPath), { recursive: true });
    fs.writeFileSync(mcpPath, "{ not json", "utf-8");

    runInitCommand(["--tools", "cursor", "--no-gitignore"], { cwd: dir });

    assert.ok(fs.existsSync(`${mcpPath}.bak`));
    const mcp = JSON.parse(fs.readFileSync(mcpPath, "utf-8"));
    assert.ok(mcp.mcpServers.chronicle);
  } finally {
    cleanup(dir);
  }
});
