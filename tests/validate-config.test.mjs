import test from "node:test";
import assert from "node:assert/strict";
import { validateConfig } from "../src/config/validate-config.mjs";

test("validateConfig: accepts valid config", () => {
  const result = validateConfig({
    workspaces: [{ root: "apps", src: "src" }],
    outputs: { graph: ".chronicle/graph.json", index: ".chronicle/index.json" },
    slice: { preset: "fsd-monorepo" },
    imports: { workspacePrefixes: ["@scope/"] },
  });

  assert.equal(result.errors.length, 0);
});

test("validateConfig: rejects missing workspaces", () => {
  const result = validateConfig({
    outputs: { graph: "a.json", index: "b.json" },
  });

  assert.ok(result.errors.some((error) => error.includes("workspaces")));
});

test("validateConfig: warns on empty workspacePrefixes for fsd preset", () => {
  const result = validateConfig({
    workspaces: [{ root: "apps", src: "src" }],
    outputs: { graph: "a.json", index: "b.json" },
    slice: { preset: "fsd-monorepo" },
    imports: { workspacePrefixes: [] },
  });

  assert.equal(result.errors.length, 0);
  assert.ok(result.warnings.length > 0);
});

test("validateConfig: accepts fsd-solo preset", () => {
  const result = validateConfig({
    workspaces: [{ root: "src", src: "." }],
    outputs: { graph: "a.json", index: "b.json" },
    slice: { preset: "fsd-solo" },
  });

  assert.equal(result.errors.length, 0);
});

test("validateConfig: rejects unknown preset", () => {
  const result = validateConfig({
    workspaces: [{ root: "src", src: "." }],
    outputs: { graph: "a.json", index: "b.json" },
    slice: { preset: "invalid-preset" },
  });

  assert.ok(result.errors.some((e) => e.includes("slice.preset")));
});

test("validateConfig: warns when fsd-solo used with monorepo workspaces", () => {
  const result = validateConfig({
    workspaces: [{ root: "apps", src: "src" }],
    outputs: { graph: "a.json", index: "b.json" },
    slice: { preset: "fsd-solo" },
  });

  assert.equal(result.errors.length, 0);
  assert.ok(result.warnings.some((w) => w.includes("fsd-solo")));
});
