import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { generateGraph, generateIndex, loadConfig } from "../src/index.mjs";

test("integration smoke: generates graph and index from package sources", () => {
  const fixtureRoot = fs.mkdtempSync(path.join(os.tmpdir(), "chronicle-smoke-"));

  try {
    const entityDir = path.join(fixtureRoot, "src", "entities", "user", "lib");
    fs.mkdirSync(entityDir, { recursive: true });
    fs.writeFileSync(
      path.join(entityDir, "use-user.ts"),
      "export function useUser() { return { id: 1 }; }\n",
    );
    fs.writeFileSync(
      path.join(fixtureRoot, "tsconfig.json"),
      JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", strict: true } }),
    );
    fs.writeFileSync(
      path.join(fixtureRoot, "chronicle.config.json"),
      JSON.stringify({
        workspaces: [{ root: "src", src: "." }],
        slice: { preset: "fsd-solo" },
        outputs: {
          graph: ".chronicle/graph.json",
          index: ".chronicle/index.json",
        },
      }),
    );

    const { config, rootDir } = loadConfig({ cwd: fixtureRoot });
    const graphResult = generateGraph({ config, rootDir, silent: true });
    const indexResult = generateIndex({ config, rootDir, silent: true });

    assert.ok(graphResult.graph.stats.totalFiles > 0);
    assert.ok(indexResult.index.meta.totalFiles > 0);
    assert.ok(indexResult.index.symbols.useUser);
  } finally {
    fs.rmSync(fixtureRoot, { recursive: true, force: true });
  }
});
