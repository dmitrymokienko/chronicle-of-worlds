import ts from "typescript";
import { resolvePreset } from "../../presets/index.mjs";

/**
 * @param {string[]} files
 * @param {import('typescript').Program} program
 * @param {Record<string, { dependencies: Set<string> }>} sliceMap
 * @param {string} rootDir
 * @param {import('../../config/defaults.mjs').TChronicleConfig} config
 * @param {(filePath: string) => import('typescript').ParsedCommandLine | null} getTsConfigForFile
 */
export function analyzeCrossSliceDeps(files, program, sliceMap, rootDir, config, getTsConfigForFile) {
  const { getSliceId, isTrackableImport, isWorkspacePackageImport } = resolvePreset(config);
  for (const fileName of files) {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile) continue;
    const fileSliceId = getSliceId(fileName, rootDir);
    if (!fileSliceId || !sliceMap[fileSliceId]) continue;

    ts.forEachChild(sourceFile, function visit(node) {
      if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
        const moduleName = node.moduleSpecifier.text;
        if (!isTrackableImport(moduleName, config.imports)) return;

        if (isWorkspacePackageImport(moduleName, config.imports)) {
          sliceMap[fileSliceId].dependencies.add(moduleName);
        } else {
          const tsConfig = getTsConfigForFile(fileName);
          const resolved = ts.resolveModuleName(moduleName, fileName, tsConfig?.options || {}, ts.sys);
          if (resolved.resolvedModule) {
            const targetSliceId = getSliceId(resolved.resolvedModule.resolvedFileName, rootDir);
            if (targetSliceId && targetSliceId !== fileSliceId) {
              sliceMap[fileSliceId].dependencies.add(targetSliceId);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    });
  }
}
