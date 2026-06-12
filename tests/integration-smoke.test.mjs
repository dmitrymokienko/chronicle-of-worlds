import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { generateGraph, generateIndex, loadConfig } from "../src/index.mjs";

const PACKAGE_ROOT = path.resolve(import.meta.dirname, "..");
const TEMP_OUTPUT_DIR = ".chronicle-smoke-tmp";

test("integration smoke: generates graph and index from package sources", () => {
  const { config, rootDir } = loadConfig({ cwd: PACKAGE_ROOT });
  const outputDir = path.join(rootDir, TEMP_OUTPUT_DIR);
  fs.mkdirSync(outputDir, { recursive: true });

  const testConfig = {
    ...config,
    outputs: {
      graph: `${TEMP_OUTPUT_DIR}/graph.json`,
      index: `${TEMP_OUTPUT_DIR}/index.json`,
    },
  };

  try {
    const graphResult = generateGraph({ config: testConfig, rootDir, silent: true });
    const indexResult = generateIndex({ config: testConfig, rootDir, silent: true });

    assert.ok(graphResult.graph.stats.totalFiles > 0);
    assert.ok(indexResult.index.meta.totalFiles > 0);
    // Symbol/declaration parsing is covered by TypeScript unit test fixtures.
  } finally {
    fs.rmSync(outputDir, { recursive: true, force: true });
  }
});
