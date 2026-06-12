import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { parseQueryArgv } from "../src/query/query-filters.mjs";
import { loadConfig, queryImpact, querySymbol } from "../src/index.mjs";

test("parseQueryArgv: parses filter flags", () => {
  const { positional, filters } = parseQueryArgv([
    "impact",
    "Button",
    "--file",
    "packages/shared/src/ui/primitives/button.tsx",
    "--app",
    "platform",
  ]);

  assert.deepEqual(positional, ["impact", "Button"]);
  assert.equal(filters.file, "packages/shared/src/ui/primitives/button.tsx");
  assert.equal(filters.app, "platform");
});

test("querySymbol: filters duplicate symbols by slice", { skip: !fs.existsSync(path.resolve(import.meta.dirname, "../../../.kimi/skills/agent-navigation/index.json")) }, () => {
  const repoRoot = path.resolve(import.meta.dirname, "../../..");
  const { config, rootDir } = loadConfig({ cwd: repoRoot });

  const result = querySymbol(config, rootDir, "LoginButton", { slice: "platform/entities/auth" });
  assert.equal(result.query, "symbol");
  if ("results" in result) {
    assert.ok(result.results.every((entry) => entry.sliceId === "platform/entities/auth"));
  } else {
    assert.equal(result.symbol.sliceId, "platform/entities/auth");
  }
});

test("queryImpact: filters by declaration file", { skip: !fs.existsSync(path.resolve(import.meta.dirname, "../../../.kimi/skills/analyze-impact/graph.json")) }, () => {
  const repoRoot = path.resolve(import.meta.dirname, "../../..");
  const { config, rootDir } = loadConfig({ cwd: repoRoot });

  const result = queryImpact(config, rootDir, "cn", {
    file: "packages/shared/src/lib/utils.ts",
  });

  assert.equal(result.query, "impact");
  assert.equal(result.declarations.length, 1);
  assert.equal(result.declarations[0].file, "packages/shared/src/lib/utils.ts");
});
