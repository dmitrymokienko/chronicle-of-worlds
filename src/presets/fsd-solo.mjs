import path from "node:path";

/**
 * Preset for solo (single-app) FSD projects where FSD layers live directly
 * under the configured src directory.
 *
 * Expected workspace config:
 *   workspaces: [{ root: "src", src: "." }]
 *
 * Resulting relative paths (from rootDir):
 *   src/entities/auth/lib/use-auth.ts  → sliceId "entities/auth"
 *   src/shared/ui/button.tsx           → sliceId "shared/ui"
 *   src/app/providers/index.ts         → sliceId "app"
 */

/**
 * @param {string} filePath
 * @param {string} rootDir
 * @returns {string | null}
 */
export function getSliceId(filePath, rootDir) {
  const rel = path.relative(rootDir, filePath);
  const parts = rel.split(path.sep);

  // Expect: src/<layer>[/<slice>]/...
  if (parts[0] !== "src") return null;
  const layer = parts[1];
  if (!layer || layer.includes(".")) return null;

  const next = parts[2];
  if (!next || next.includes(".")) return layer;
  return `${layer}/${next}`;
}

/**
 * @param {string} filePath
 * @param {string | null} sliceId
 * @param {string} rootDir
 * @returns {string | null}
 */
export function getSegment(filePath, sliceId, rootDir) {
  if (!sliceId) return null;
  const rel = path.relative(rootDir, filePath);
  const parts = sliceId.split("/");
  const prefix = path.join("src", ...parts);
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
 * @returns {string | null}
 */
export function getSliceDirPath(sliceId) {
  if (!sliceId) return null;
  return path.join("src", ...sliceId.split("/"));
}
