import path from "node:path";
import {
  isTrackableImport,
  isWorkspacePackageImport,
  getSegment as monoGetSegment,
  getSliceDirPath as monoGetSliceDirPath,
  getSliceId as monoGetSliceId,
} from "./fsd-monorepo.mjs";
import {
  getSegment as soloGetSegment,
  getSliceDirPath as soloGetSliceDirPath,
  getSliceId as soloGetSliceId,
} from "./fsd-solo.mjs";

/**
 * @typedef {{
 *   getSliceId: (filePath: string, rootDir: string) => string | null,
 *   getSegment: (filePath: string, sliceId: string | null, rootDir: string, apps?: string[]) => string | null,
 *   getSliceDirPath: (sliceId: string, apps?: string[]) => string | null,
 *   isTrackableImport: (moduleName: string, imports: import('../config/defaults.mjs').TImportsConfig) => boolean,
 *   isWorkspacePackageImport: (moduleName: string, imports: import('../config/defaults.mjs').TImportsConfig) => boolean,
 * }} TPreset
 */

/**
 * Resolve the active preset strategy from config.
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @returns {TPreset}
 */
export function resolvePreset(config) {
  const preset = config.slice?.preset ?? "fsd-monorepo";

  if (preset === "fsd-solo") {
    return {
      getSliceId: soloGetSliceId,
      getSegment: (filePath, sliceId, rootDir, _apps) => soloGetSegment(filePath, sliceId, rootDir),
      getSliceDirPath: (sliceId, _apps) => soloGetSliceDirPath(sliceId),
      isTrackableImport,
      isWorkspacePackageImport,
    };
  }

  // Default: fsd-monorepo
  return {
    getSliceId: monoGetSliceId,
    getSegment: monoGetSegment,
    getSliceDirPath: monoGetSliceDirPath,
    isTrackableImport,
    isWorkspacePackageImport,
  };
}

// Re-export for callers that only need the path utilities without a config
export { path };
