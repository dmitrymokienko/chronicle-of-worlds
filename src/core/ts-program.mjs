import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

export const DEFAULT_COMPILER_OPTIONS = {
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  jsx: ts.JsxEmit.ReactJSX,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  allowImportingTsExtensions: true,
  noEmit: true,
  skipLibCheck: true,
  strict: true,
};

/**
 * @param {string} rootDir
 * @param {Map<string, import('typescript').ParsedCommandLine>} [cache]
 */
export function createTsConfigResolver(rootDir, cache = new Map()) {
  /**
   * @param {string} filePath
   * @returns {import('typescript').ParsedCommandLine | null}
   */
  function getTsConfigForFile(filePath) {
    let dir = path.dirname(filePath);
    while (dir.startsWith(rootDir)) {
      const configPath = path.join(dir, "tsconfig.json");
      if (fs.existsSync(configPath)) {
        if (!cache.has(configPath)) {
          const configFile = ts.readConfigFile(configPath, ts.sys.readFile);
          cache.set(configPath, ts.parseJsonConfigFileContent(configFile.config, ts.sys, dir));
        }
        return cache.get(configPath) ?? null;
      }
      dir = path.dirname(dir);
    }
    return null;
  }

  return { getTsConfigForFile, cache };
}

/**
 * @param {string[]} files
 * @param {import('typescript').CompilerOptions} [compilerOptions]
 * @param {(filePath: string) => import('typescript').ParsedCommandLine | null} [getTsConfigForFile]
 */
export function createTsProgram(files, compilerOptions = DEFAULT_COMPILER_OPTIONS, getTsConfigForFile = null) {
  const mergedPaths = { ...(compilerOptions.paths ?? {}) };
  const seenConfigs = new Set();

  if (getTsConfigForFile) {
    for (const file of files) {
      const config = getTsConfigForFile(file);
      if (!config || seenConfigs.has(config)) continue;
      seenConfigs.add(config);
      if (config.options.paths) {
        Object.assign(mergedPaths, config.options.paths);
      }
    }
  }

  const options = {
    ...compilerOptions,
    ...(Object.keys(mergedPaths).length > 0 ? { paths: mergedPaths } : {}),
  };

  return ts.createProgram(files, options);
}
