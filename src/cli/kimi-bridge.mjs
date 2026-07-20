#!/usr/bin/env node
/**
 * Kimi plugin bridge: reads JSON params from stdin, runs chronicle query.
 * Usage: node kimi-bridge.mjs <symbol|impact|slice|file> [--cwd <repoRoot>] [--config <path>]
 */
import fs from "node:fs";
import { loadConfig } from "../config/load-config.mjs";
import { queryFile, queryImpact, querySlice, querySymbol } from "../query/query-engine.mjs";
import { resolveConfigOptions } from "./resolve-config-options.mjs";

const PARAM_KEYS = {
  symbol: "name",
  impact: "name",
  slice: "slice_id",
  file: "path",
};

function readParams() {
  try {
    const raw = fs.readFileSync(0, "utf8").trim();
    if (!raw) return {};
    return JSON.parse(raw);
  } catch (error) {
    return { error: `Invalid JSON on stdin: ${error instanceof Error ? error.message : String(error)}` };
  }
}

function buildFilters(params) {
  const filters = {};
  if (typeof params.file === "string" && params.file) filters.file = params.file;
  if (typeof params.slice_id === "string" && params.slice_id) filters.slice = params.slice_id;
  if (typeof params.slice === "string" && params.slice) filters.slice = params.slice;
  if (typeof params.app === "string" && params.app) filters.app = params.app;
  return filters;
}

const command = process.argv[2];
const params = readParams();
const paramKey = PARAM_KEYS[command];

if (params.error) {
  console.log(JSON.stringify({ error: params.error }));
  process.exit(0);
}

if (!command || !paramKey) {
  console.log(JSON.stringify({ error: `Unknown bridge command: ${command}` }));
  process.exit(0);
}

const arg = params[paramKey];
if (!arg || typeof arg !== "string") {
  console.log(JSON.stringify({ error: `Missing required parameter for ${command}` }));
  process.exit(0);
}

let result;
try {
  const { config, rootDir } = loadConfig(resolveConfigOptions());
  const filters = buildFilters(params);

  switch (command) {
    case "symbol":
      result = querySymbol(config, rootDir, arg, filters);
      break;
    case "impact":
      result = queryImpact(config, rootDir, arg, filters);
      break;
    case "slice":
      result = querySlice(config, rootDir, arg);
      break;
    case "file":
      result = queryFile(config, rootDir, arg);
      break;
    default:
      result = { error: `Unknown bridge command: ${command}` };
  }
} catch (error) {
  result = { error: error instanceof Error ? error.message : String(error) };
}

console.log(JSON.stringify(result, null, 2));
