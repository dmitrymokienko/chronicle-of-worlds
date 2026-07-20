import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { queryFile, queryImpact, querySlice, querySymbol } from "../src/query/query-engine.mjs";

/** @returns {{ dir: string, config: import('../src/config/defaults.mjs').TChronicleConfig }} */
function makeFixture() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronicle-query-"));
  const indexDir = path.join(dir, ".chronicle", "agent-navigation");
  const graphDir = path.join(dir, ".chronicle", "analyze-impact");
  fs.mkdirSync(indexDir, { recursive: true });
  fs.mkdirSync(graphDir, { recursive: true });

  const index = {
    generatedAt: "2026-07-20T00:00:00.000Z",
    symbols: {
      useAuth: {
        name: "useAuth",
        file: "apps/platform/src/entities/auth/lib/use-auth.ts",
        line: 10,
        type: "Hook",
        sliceId: "platform/entities/auth",
      },
      Button: [
        {
          name: "Button",
          file: "packages/shared/src/ui/button.tsx",
          line: 1,
          type: "Component",
          sliceId: "shared/ui",
        },
        {
          name: "Button",
          file: "apps/landing/src/shared/ui/button.tsx",
          line: 1,
          type: "Component",
          sliceId: "landing/shared/ui",
        },
      ],
    },
    slices: {
      "platform/entities/auth": {
        app: "platform",
        layer: "entities",
        dependencies: ["shared/ui"],
      },
    },
  };

  const graph = {
    functions: [
      {
        name: "useAuth",
        file: "apps/platform/src/entities/auth/lib/use-auth.ts",
        line: 10,
        type: "Hook",
        callers: [{ file: "apps/platform/src/features/login/ui.tsx", line: 5 }],
        dependents: [{ file: "apps/platform/src/features/login/ui.tsx", line: 2 }],
      },
      {
        name: "Button",
        file: "packages/shared/src/ui/button.tsx",
        line: 1,
        type: "Component",
        callers: [],
        dependents: [],
      },
    ],
    reverse: {
      dependents: {
        "apps/platform/src/entities/auth/lib/use-auth.ts": ["apps/platform/src/features/login/ui.tsx"],
      },
      callers: {
        "apps/platform/src/entities/auth/lib/use-auth.ts": ["apps/platform/src/features/login/ui.tsx"],
      },
    },
  };

  fs.writeFileSync(path.join(indexDir, "index.json"), JSON.stringify(index), "utf-8");
  fs.writeFileSync(path.join(graphDir, "graph.json"), JSON.stringify(graph), "utf-8");

  const config = {
    outputs: {
      graph: ".chronicle/analyze-impact/graph.json",
      index: ".chronicle/agent-navigation/index.json",
    },
    query: { artifactRoots: [".chronicle"] },
  };

  return { dir, config };
}

test("querySymbol: rejects prototype keys (__proto__)", () => {
  const { dir, config } = makeFixture();
  try {
    const result = querySymbol(config, dir, "__proto__");
    assert.equal(result.error, 'Symbol "__proto__" not found in agent index');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("querySymbol: returns unique symbol and slice metadata", () => {
  const { dir, config } = makeFixture();
  try {
    const result = querySymbol(config, dir, "useAuth");
    assert.equal(result.query, "symbol");
    assert.equal(result.symbol.sliceId, "platform/entities/auth");
    assert.equal(result.slice.app, "platform");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("querySymbol: filters duplicates by app", () => {
  const { dir, config } = makeFixture();
  try {
    const result = querySymbol(config, dir, "Button", { app: "landing" });
    assert.equal(result.query, "symbol");
    assert.equal(result.results.length, 1);
    assert.equal(result.results[0].sliceId, "landing/shared/ui");
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("queryImpact: errors when slice/app filter needs missing index", () => {
  const { dir, config } = makeFixture();
  try {
    fs.rmSync(path.join(dir, ".chronicle", "agent-navigation", "index.json"));
    const result = queryImpact(config, dir, "useAuth", { app: "platform" });
    assert.match(result.error, /Index not found \(required for --slice\/--app/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("queryImpact: returns callers/dependents", () => {
  const { dir, config } = makeFixture();
  try {
    const result = queryImpact(config, dir, "useAuth");
    assert.equal(result.query, "impact");
    assert.equal(result.declarations.length, 1);
    assert.equal(result.declarations[0].callers.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("querySlice: returns slice and its symbols", () => {
  const { dir, config } = makeFixture();
  try {
    const result = querySlice(config, dir, "platform/entities/auth");
    assert.equal(result.query, "slice");
    assert.ok(result.symbols.some((s) => s.name === "useAuth"));
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("querySlice: rejects prototype keys", () => {
  const { dir, config } = makeFixture();
  try {
    const result = querySlice(config, dir, "__proto__");
    assert.equal(result.error, 'Slice "__proto__" not found');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("queryFile: unknown file is an error (not empty success)", () => {
  const { dir, config } = makeFixture();
  try {
    const result = queryFile(config, dir, "apps/missing/file.ts");
    assert.equal(result.error, 'File "apps/missing/file.ts" not found in call graph');
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("queryFile: normalizes backslashes and returns reverse deps", () => {
  const { dir, config } = makeFixture();
  try {
    const result = queryFile(config, dir, "apps\\platform\\src\\entities\\auth\\lib\\use-auth.ts");
    assert.equal(result.query, "file");
    assert.equal(result.file, "apps/platform/src/entities/auth/lib/use-auth.ts");
    assert.equal(result.reverse.dependents.length, 1);
    assert.equal(result.declarations.length, 1);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("querySymbol: missing artifacts mention graph && index", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "chronicle-empty-"));
  try {
    const config = {
      outputs: { graph: "g.json", index: "i.json" },
      query: { artifactRoots: [] },
    };
    const result = querySymbol(config, dir, "x");
    assert.match(result.error, /chronicle graph && chronicle index/);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
