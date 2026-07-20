import fs from "node:fs";
import path from "node:path";
import { matchesFileFilter, matchesSliceFilter, normalizePath, normalizeQueryFilters } from "./query-filters.mjs";

/**
 * @typedef {import('./query-filters.mjs').TQueryFilters} TQueryFilters
 */

const ARTIFACT_HINT = "Artifacts are local (often gitignored). Run: chronicle graph && chronicle index";

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @param {string} relativePath
 */
function resolveOutputPath(config, rootDir, outputRelative) {
  const direct = path.join(rootDir, outputRelative);
  if (fs.existsSync(direct)) return direct;

  const parts = outputRelative.split("/");
  const fileName = parts.at(-1);
  const skillFolder = parts.at(-2);

  if (fileName && skillFolder) {
    for (const root of config.query?.artifactRoots ?? []) {
      const candidate = path.join(rootDir, root, skillFolder, fileName);
      if (fs.existsSync(candidate)) return candidate;
    }
  }

  return direct;
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 */
export function resolveIndexPath(config, rootDir) {
  return resolveOutputPath(config, rootDir, config.outputs.index);
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 */
export function resolveGraphPath(config, rootDir) {
  return resolveOutputPath(config, rootDir, config.outputs.graph);
}

/**
 * @param {string} filePath
 */
function loadJson(filePath) {
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, "utf-8"));
}

/**
 * Own-property lookup that ignores Object.prototype keys (__proto__, etc.).
 * @param {Record<string, unknown> | null | undefined} dict
 * @param {string} key
 */
function ownEntry(dict, key) {
  if (!dict || typeof dict !== "object") return undefined;
  if (!Object.hasOwn(dict, key)) return undefined;
  return dict[key];
}

/**
 * @param {unknown} symbol
 * @param {TQueryFilters} filters
 */
function symbolMatchesFilters(symbol, filters) {
  if (!symbol || typeof symbol !== "object") return false;
  const info = /** @type {{ file?: string, sliceId?: string }} */ (symbol);
  if (!matchesFileFilter(info.file ?? "", filters)) return false;
  if ((filters.slice || filters.app) && !matchesSliceFilter(info.sliceId, filters)) return false;
  return true;
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @param {string} name
 * @param {TQueryFilters} [filters]
 */
export function querySymbol(config, rootDir, name, filters = {}) {
  const normalizedFilters = normalizeQueryFilters(filters);
  const indexPath = resolveIndexPath(config, rootDir);
  const index = loadJson(indexPath);
  if (!index) return { error: `Index not found. ${ARTIFACT_HINT}` };

  const symbol = ownEntry(index.symbols, name);
  if (symbol === undefined) return { error: `Symbol "${name}" not found in agent index` };

  if (Array.isArray(symbol)) {
    const results = symbol.filter((entry) => symbolMatchesFilters(entry, normalizedFilters));
    if (results.length === 0) {
      return { error: `Symbol "${name}" not found for the given filters` };
    }
    return { query: "symbol", name, filters: normalizedFilters, results };
  }

  if (!symbolMatchesFilters(symbol, normalizedFilters)) {
    return { error: `Symbol "${name}" not found for the given filters` };
  }

  const result = { query: "symbol", name, filters: normalizedFilters, symbol };
  const sliceId = /** @type {{ sliceId?: string }} */ (symbol).sliceId;
  const slice = sliceId ? ownEntry(index.slices, sliceId) : undefined;
  if (sliceId && slice) {
    result.slice = {
      app: /** @type {{ app?: string }} */ (slice).app,
      layer: /** @type {{ layer?: string }} */ (slice).layer,
      dependencies: /** @type {{ dependencies?: string[] }} */ (slice).dependencies,
    };
  }
  return result;
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @param {string} name
 * @param {TQueryFilters} [filters]
 */
export function queryImpact(config, rootDir, name, filters = {}) {
  const normalizedFilters = normalizeQueryFilters(filters);
  const graphPath = resolveGraphPath(config, rootDir);
  const graph = loadJson(graphPath);
  if (!graph) return { error: `Graph not found. ${ARTIFACT_HINT}` };

  const needsIndex = Boolean(normalizedFilters.slice || normalizedFilters.app);
  const indexPath = resolveIndexPath(config, rootDir);
  const index = needsIndex ? loadJson(indexPath) : null;

  if (needsIndex && !index) {
    return {
      error: `Index not found (required for --slice/--app filters). ${ARTIFACT_HINT}`,
    };
  }

  let matches = graph.functions.filter((f) => f.name === name);

  if (normalizedFilters.file) {
    matches = matches.filter((m) => matchesFileFilter(m.file, normalizedFilters));
  }

  if (needsIndex && index) {
    const symbol = ownEntry(index.symbols, name);
    matches = matches.filter((m) => {
      if (Array.isArray(symbol)) {
        return symbol.some((entry) => entry.file === m.file && symbolMatchesFilters(entry, normalizedFilters));
      }
      if (symbol && typeof symbol === "object" && /** @type {{ file?: string }} */ (symbol).file === m.file) {
        return symbolMatchesFilters(symbol, normalizedFilters);
      }
      return matchesSliceFilter(graphSliceIdForFile(index, m.file), normalizedFilters);
    });
  }

  if (matches.length === 0) {
    return { error: `Symbol "${name}" not found in call graph for the given filters` };
  }

  return {
    query: "impact",
    name,
    filters: normalizedFilters,
    declarations: matches.map((m) => ({
      file: m.file,
      line: m.line,
      type: m.type,
      callers: m.callers,
      dependents: m.dependents,
    })),
  };
}

/**
 * @param {Record<string, unknown>} index
 * @param {string} file
 */
function graphSliceIdForFile(index, file) {
  for (const [symName, info] of Object.entries(index.symbols ?? {})) {
    if (!Object.hasOwn(index.symbols, symName)) continue;
    if (Array.isArray(info)) {
      const match = info.find((entry) => entry.file === file);
      if (match?.sliceId) return match.sliceId;
    } else if (info && typeof info === "object" && /** @type {{ file?: string }} */ (info).file === file) {
      return /** @type {{ sliceId?: string }} */ (info).sliceId;
    }
  }
  return undefined;
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @param {string} sliceId
 */
export function querySlice(config, rootDir, sliceId) {
  const indexPath = resolveIndexPath(config, rootDir);
  const index = loadJson(indexPath);
  if (!index) return { error: `Index not found. ${ARTIFACT_HINT}` };

  const slice = ownEntry(index.slices, sliceId);
  if (slice === undefined) return { error: `Slice "${sliceId}" not found` };

  const sliceSymbols = [];
  for (const [symName, info] of Object.entries(index.symbols ?? {})) {
    if (!Object.hasOwn(index.symbols, symName)) continue;
    if (Array.isArray(info)) {
      for (const variant of info) {
        if (variant.sliceId === sliceId) sliceSymbols.push({ name: symName, ...variant });
      }
    } else if (info && typeof info === "object" && /** @type {{ sliceId?: string }} */ (info).sliceId === sliceId) {
      sliceSymbols.push({ name: symName, ...info });
    }
  }

  return { query: "slice", sliceId, slice, symbols: sliceSymbols };
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @param {string} filePath
 */
export function queryFile(config, rootDir, filePath) {
  const graphPath = resolveGraphPath(config, rootDir);
  const graph = loadJson(graphPath);
  if (!graph) return { error: `Graph not found. ${ARTIFACT_HINT}` };

  const normalized = normalizePath(filePath);
  if (!normalized) {
    return { error: "Missing file path. Usage: chronicle query file <relative-path>" };
  }

  const reverseDependents = ownEntry(graph.reverse?.dependents, normalized);
  const reverseCallers = ownEntry(graph.reverse?.callers, normalized);
  const declarations = graph.functions
    .filter((f) => f.file === normalized)
    .map((d) => ({
      name: d.name,
      type: d.type,
      line: d.line,
      callersCount: d.callers.length,
      dependentsCount: d.dependents.length,
    }));

  const hasReverse =
    (Array.isArray(reverseDependents) && reverseDependents.length > 0) ||
    (Array.isArray(reverseCallers) && reverseCallers.length > 0);

  if (!hasReverse && declarations.length === 0) {
    return { error: `File "${normalized}" not found in call graph` };
  }

  return {
    query: "file",
    file: normalized,
    reverse: {
      dependents: Array.isArray(reverseDependents) ? reverseDependents : [],
      callers: Array.isArray(reverseCallers) ? reverseCallers : [],
    },
    declarations,
  };
}
