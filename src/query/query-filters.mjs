/**
 * @typedef {{ file?: string, slice?: string, app?: string }} TQueryFilters
 */

/**
 * Normalizes a file path argument: strips a leading "./" and converts
 * backslashes to forward slashes. Returns undefined for empty input.
 * @param {string} [value]
 */
export function normalizePath(value) {
  if (!value) return undefined;
  return value.replace(/^\.\//, "").replace(/\\/g, "/");
}

/**
 * @param {TQueryFilters} filters
 * @returns {TQueryFilters}
 */
export function normalizeQueryFilters(filters = {}) {
  const slice = filters.slice?.trim() || undefined;
  const app = filters.app?.trim() || undefined;

  return {
    file: normalizePath(filters.file),
    slice,
    app,
  };
}

/**
 * @param {string | undefined} sliceId
 * @param {TQueryFilters} filters
 */
export function matchesSliceFilter(sliceId, filters) {
  if (!sliceId) return false;
  if (filters.slice && sliceId !== filters.slice && !sliceId.startsWith(`${filters.slice}/`)) {
    return false;
  }
  if (filters.app && !sliceId.startsWith(`${filters.app}/`) && sliceId !== filters.app) {
    return false;
  }
  return true;
}

/**
 * @param {string} file
 * @param {TQueryFilters} filters
 */
export function matchesFileFilter(file, filters) {
  if (!filters.file) return true;
  const normalized = normalizePath(file);
  return normalized === filters.file || normalized.endsWith(`/${filters.file}`);
}

/**
 * @param {string[]} argv
 * @returns {{ positional: string[], filters: TQueryFilters }}
 */
export function parseQueryArgv(argv) {
  const positional = [];
  const filters = {};

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--file" && argv[i + 1]) {
      filters.file = argv[++i];
      continue;
    }
    if (arg === "--slice" && argv[i + 1]) {
      filters.slice = argv[++i];
      continue;
    }
    if (arg === "--app" && argv[i + 1]) {
      filters.app = argv[++i];
      continue;
    }
    positional.push(arg);
  }

  return { positional, filters: normalizeQueryFilters(filters) };
}
