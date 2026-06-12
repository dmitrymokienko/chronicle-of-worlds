import fs from "node:fs";
import path from "node:path";
import { resolvePreset } from "../../presets/index.mjs";
import { collectSourceFiles } from "../collect-files.mjs";
import { createTsConfigResolver, createTsProgram } from "../ts-program.mjs";
import { writeArtifact } from "../write-artifact.mjs";
import { analyzeCrossSliceDeps } from "./cross-slice-deps.mjs";
import { parseFile } from "./parse-file.mjs";

/**
 * @param {string} rootDir
 * @param {string} slicePath
 */
function getSliceDescription(rootDir, slicePath) {
  if (!slicePath) return null;

  const readmePath = path.join(rootDir, slicePath, "README.md");
  const agentsPath = path.join(rootDir, slicePath, "AGENTS.md");
  const indexPath = path.join(rootDir, slicePath, "index.ts");

  if (fs.existsSync(readmePath)) {
    return fs
      .readFileSync(readmePath, "utf-8")
      .split("\n")[0]
      .replace(/^#+\s*/, "")
      .trim();
  }
  if (fs.existsSync(agentsPath)) {
    return fs
      .readFileSync(agentsPath, "utf-8")
      .split("\n")[0]
      .replace(/^#+\s*/, "")
      .trim();
  }
  if (fs.existsSync(indexPath)) {
    const content = fs.readFileSync(indexPath, "utf-8");
    const jsdocMatch = content.match(/\/\*\*\s*\n\s*\*\s*(.+?)\n/);
    if (jsdocMatch) return jsdocMatch[1].trim();
  }
  return null;
}

function getLayer(sliceId) {
  const parts = sliceId.split("/");
  return parts.length >= 2 ? parts[1] : null;
}

function getApp(sliceId) {
  return sliceId.split("/")[0];
}

/**
 * @param {{ config: import('../../config/defaults.mjs').TChronicleConfig, rootDir: string, silent?: boolean }} options
 */
export function generateIndex({ config, rootDir, silent = false }) {
  const log = silent ? () => {} : console.log.bind(console);

  log("Generating agent index...");
  const files = collectSourceFiles(config, rootDir);
  log(`Found ${files.length} files`);

  const { getTsConfigForFile } = createTsConfigResolver(rootDir);
  const program = createTsProgram(files, undefined, getTsConfigForFile);
  const apps = config.slice.apps ?? [];
  const { getSliceDirPath } = resolvePreset(config);

  const symbolMap = {};
  const sliceMap = {};

  log("Parsing symbols...");
  const parseErrors = [];
  for (const fileName of files) {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile) continue;

    let result;
    try {
      result = parseFile(sourceFile, fileName, rootDir, config);
    } catch (err) {
      parseErrors.push({ file: fileName, error: err.message });
      console.warn(`chronicle: skipping ${path.relative(rootDir, fileName)}: ${err.message}`);
      continue;
    }

    for (const sym of result.symbols) {
      if (symbolMap[sym.name]) {
        if (!Array.isArray(symbolMap[sym.name])) {
          symbolMap[sym.name] = [symbolMap[sym.name]];
        }
        symbolMap[sym.name].push(sym);
      } else {
        symbolMap[sym.name] = sym;
      }
    }

    if (result.sliceId) {
      if (!sliceMap[result.sliceId]) {
        sliceMap[result.sliceId] = {
          app: getApp(result.sliceId),
          layer: getLayer(result.sliceId),
          segmentFiles: {},
          exports: new Set(),
          description: getSliceDescription(rootDir, getSliceDirPath(result.sliceId, apps)),
          dependencies: new Set(),
        };
      }

      if (result.segment) {
        if (!sliceMap[result.sliceId].segmentFiles[result.segment]) {
          sliceMap[result.sliceId].segmentFiles[result.segment] = [];
        }
        const fileRel = path.relative(rootDir, fileName);
        if (!sliceMap[result.sliceId].segmentFiles[result.segment].includes(fileRel)) {
          sliceMap[result.sliceId].segmentFiles[result.segment].push(fileRel);
        }
      }

      for (const sym of result.symbols) {
        sliceMap[result.sliceId].exports.add(sym.name);
      }
    }
  }

  if (parseErrors.length > 0) {
    log(`Skipped ${parseErrors.length} file(s) due to parse errors`);
  }

  log("Analyzing cross-slice dependencies...");
  analyzeCrossSliceDeps(files, program, sliceMap, rootDir, config, getTsConfigForFile);

  const serializedSlices = {};
  for (const [sliceId, data] of Object.entries(sliceMap)) {
    serializedSlices[sliceId] = {
      app: data.app,
      layer: data.layer,
      description: data.description,
      segmentFiles: data.segmentFiles,
      exports: Array.from(data.exports).sort(),
      dependencies: Array.from(data.dependencies).sort(),
    };
  }

  const index = {
    meta: {
      generatedAt: new Date().toISOString(),
      totalFiles: files.length,
      totalSymbols: Object.keys(symbolMap).length,
      totalSlices: Object.keys(sliceMap).length,
      parseErrors: parseErrors.length > 0 ? parseErrors : undefined,
    },
    symbols: symbolMap,
    slices: serializedSlices,
  };

  const outputPath = writeArtifact(rootDir, config.outputs.index, index);
  log(`Index saved: ${config.outputs.index}`);
  log(`Symbols: ${index.meta.totalSymbols}, Slices: ${index.meta.totalSlices}`);

  return { outputPath, index, files };
}
