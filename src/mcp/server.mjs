#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import { resolveConfigOptions } from "../cli/resolve-config-options.mjs";
import { loadConfig } from "../config/load-config.mjs";
import { queryFile, queryImpact, querySlice, querySymbol } from "../query/query-engine.mjs";

const PACKAGE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PACKAGE_VERSION = JSON.parse(fs.readFileSync(path.join(PACKAGE_ROOT, "package.json"), "utf-8")).version;

const TOOL_ANNOTATIONS = { readOnlyHint: true };

function buildFilters(args) {
  const filters = {};
  if (args.file) filters.file = args.file;
  if (args.slice_id) filters.slice = args.slice_id;
  if (args.slice) filters.slice = args.slice;
  if (args.app) filters.app = args.app;
  return filters;
}

/**
 * Query-engine failures are returned as `{ error: string }` payloads; surface
 * them as MCP tool errors (isError: true) instead of indistinguishable success.
 *
 * @param {Record<string, unknown>} result
 */
function jsonText(result) {
  const response = {
    content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
  };
  if (result && typeof result === "object" && "error" in result) {
    response.isError = true;
  }
  return response;
}

let config, rootDir;
try {
  const result = loadConfig(resolveConfigOptions());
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
  version: PACKAGE_VERSION,
});

server.registerTool(
  "query_symbol",
  {
    description: "Find an exported symbol in the agent navigation index.",
    annotations: TOOL_ANNOTATIONS,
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
    annotations: TOOL_ANNOTATIONS,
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
    annotations: TOOL_ANNOTATIONS,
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
    annotations: TOOL_ANNOTATIONS,
    inputSchema: {
      path: z.string().describe("Relative file path"),
    },
  },
  async (args) => jsonText(queryFile(config, rootDir, args.path)),
);

const transport = new StdioServerTransport();
await server.connect(transport);
