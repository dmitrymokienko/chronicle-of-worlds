#!/usr/bin/env node
import path from "node:path";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { findConfigPath, loadConfig } from "../config/load-config.mjs";
import { queryFile, queryImpact, querySlice, querySymbol } from "../query/query-engine.mjs";

function resolveRepoRoot() {
  const cwdFlag = process.argv.indexOf("--cwd");
  if (cwdFlag !== -1 && process.argv[cwdFlag + 1]) {
    return path.resolve(process.argv[cwdFlag + 1]);
  }
  const configFlag = process.argv.indexOf("--config");
  if (configFlag !== -1 && process.argv[configFlag + 1]) {
    return path.dirname(path.resolve(process.argv[configFlag + 1]));
  }
  const envConfig = process.env.CHRONICLE_CONFIG;
  if (envConfig) {
    return path.dirname(path.resolve(envConfig));
  }
  // When launched via `npx chronicle-mcp` from a project directory, use cwd
  return findConfigPath(process.cwd()).configDir;
}

function buildFilters(args) {
  const filters = {};
  if (args.file) filters.file = args.file;
  if (args.slice_id) filters.slice = args.slice_id;
  if (args.slice) filters.slice = args.slice;
  if (args.app) filters.app = args.app;
  return filters;
}

function jsonText(result) {
  return {
    content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
  };
}

const repoRoot = resolveRepoRoot();

let config, rootDir;
try {
  const result = loadConfig({ cwd: repoRoot });
  config = result.config;
  rootDir = result.rootDir;
} catch (err) {
  process.stderr.write(`chronicle-mcp: failed to load config: ${err.message}\n`);
  process.exit(1);
}

const filterFields = {
  file: z.string().optional().describe("Optional declaration file path filter"),
  slice_id: z.string().optional().describe("Optional FSD slice id filter"),
  app: z.string().optional().describe("Optional app/package prefix filter"),
};

const server = new McpServer({
  name: "chronicle-of-worlds",
  version: "0.1.0",
});

server.registerTool(
  "query_symbol",
  {
    description: "Find an exported symbol in the agent navigation index.",
    inputSchema: {
      name: z.string().describe("Symbol name to look up"),
      ...filterFields,
    },
  },
  async (args) => jsonText(querySymbol(config, rootDir, args.name, buildFilters(args))),
);

server.registerTool(
  "query_impact",
  {
    description: "Analyze blast radius (callers and dependents) for a symbol.",
    inputSchema: {
      name: z.string().describe("Symbol name to analyze"),
      ...filterFields,
    },
  },
  async (args) => jsonText(queryImpact(config, rootDir, args.name, buildFilters(args))),
);

server.registerTool(
  "query_slice",
  {
    description: "Show slice metadata and exported symbols for an FSD slice.",
    inputSchema: {
      slice_id: z.string().describe("Slice identifier, e.g. platform/entities/auth"),
    },
  },
  async (args) => jsonText(querySlice(config, rootDir, args.slice_id)),
);

server.registerTool(
  "query_file",
  {
    description: "Show reverse dependencies and declarations for a file path.",
    inputSchema: {
      path: z.string().describe("Relative file path"),
    },
  },
  async (args) => jsonText(queryFile(config, rootDir, args.path)),
);

const transport = new StdioServerTransport();
await server.connect(transport);
