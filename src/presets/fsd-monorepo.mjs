import path from "node:path";

/**
 * @param {string} filePath
 * @param {string} rootDir
 * @returns {string | null}
 */
export function getSliceId(filePath, rootDir) {
  const rel = path.relative(rootDir, filePath);
  const parts = rel.split(path.sep);

  if (parts[0] === "apps" && parts[2] === "src") {
    const app = parts[1];
    const layer = parts[3];
    if (!layer || layer.includes(".")) return null;
    const next = parts[4];
    if (!next || next.includes(".")) return `${app}/${layer}`;
    return `${app}/${layer}/${next}`;
  }

  if (parts[0] === "packages" && parts[2] === "src") {
    const pkg = parts[1];
    const layer = parts[3];
    if (!layer || layer.includes(".")) return null;
    const next = parts[4];
    if (!next || next.includes(".")) return `${pkg}/${layer}`;
    return `${pkg}/${layer}/${next}`;
  }

  return null;
}

/**
 * @param {string} filePath
 * @param {string | null} sliceId
 * @param {string} rootDir
 * @param {string[]} apps
 * @returns {string | null}
 */
export function getSegment(filePath, sliceId, rootDir, apps = []) {
  if (!sliceId) return null;
  const rel = path.relative(rootDir, filePath);
  const parts = sliceId.split("/");
  if (parts.length < 2) return null;

  const appOrPkg = parts[0];
  const layer = parts[1];
  const slice = parts[2] || "";

  const parentDir = apps.includes(appOrPkg) ? "apps" : "packages";

  const prefix = slice
    ? path.join(parentDir, appOrPkg, "src", layer, slice)
    : path.join(parentDir, appOrPkg, "src", layer);

  if (rel.startsWith(prefix + path.sep)) {
    const after = rel.slice(prefix.length + 1);
    const segment = after.split(path.sep)[0];
    return segment && !segment.includes(".") ? segment : null;
  }
  return null;
}

/**
 * Map a sliceId back to its directory path (relative to rootDir).
 * @param {string} sliceId
 * @param {string[]} [apps]
 * @returns {string | null}
 */
export function getSliceDirPath(sliceId, apps = []) {
  if (!sliceId) return null;
  const parts = sliceId.split("/");
  const appOrPkg = parts[0];
  const parent = apps.includes(appOrPkg) ? "apps" : "packages";
  if (parts.length === 2) {
    return path.join(parent, appOrPkg, "src", parts[1]);
  }
  if (parts.length >= 3) {
    return path.join(parent, appOrPkg, "src", parts[1], parts[2]);
  }
  return null;
}

/**
 * @param {string} moduleName
 * @param {import('../config/defaults.mjs').TImportsConfig} imports
 * @returns {boolean}
 */
export function isTrackableImport(moduleName, imports) {
  if (moduleName.startsWith(".")) return true;
  for (const prefix of imports.aliasPrefixes ?? []) {
    if (moduleName.startsWith(prefix)) return true;
  }
  for (const prefix of imports.workspacePrefixes ?? []) {
    if (moduleName.startsWith(prefix)) return true;
  }
  return false;
}

/**
 * @param {string} moduleName
 * @param {import('../config/defaults.mjs').TImportsConfig} imports
 * @returns {boolean}
 */
export function isWorkspacePackageImport(moduleName, imports) {
  for (const prefix of imports.workspacePrefixes ?? []) {
    if (moduleName.startsWith(prefix)) return true;
  }
  return false;
}
