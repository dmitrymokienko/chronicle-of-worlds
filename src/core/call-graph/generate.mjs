import path from "node:path";
import { collectSourceFiles } from "../collect-files.mjs";
import { createTsConfigResolver, createTsProgram } from "../ts-program.mjs";
import { writeArtifact } from "../write-artifact.mjs";
import { buildReverseIndex } from "./build-reverse-index.mjs";
import { findCallers } from "./find-callers.mjs";
import { findDeclarations } from "./find-declarations.mjs";

/**
 * @param {{ config: import('../../config/defaults.mjs').TChronicleConfig, rootDir: string, silent?: boolean }} options
 */
export function generateGraph({ config, rootDir, silent = false }) {
  const log = silent ? () => {} : console.log.bind(console);

  log("Scanning project sources...");
  const files = collectSourceFiles(config, rootDir);
  log(`Found ${files.length} files for analysis`);

  const { getTsConfigForFile } = createTsConfigResolver(rootDir);
  const barrelCache = new Map();

  log("Initializing TypeScript program...");
  const program = createTsProgram(files, undefined, getTsConfigForFile);

  log("Finding exported declarations...");
  let declarations = [];
  const parseErrors = [];
  for (const fileName of files) {
    const sourceFile = program.getSourceFile(fileName);
    if (sourceFile) {
      try {
        declarations = declarations.concat(findDeclarations(sourceFile, fileName, rootDir, config.framework));
      } catch (err) {
        parseErrors.push({ file: fileName, error: err.message });
        console.warn(`chronicle: skipping ${path.relative(rootDir, fileName)}: ${err.message}`);
      }
    }
  }
  if (parseErrors.length > 0) {
    log(`Skipped ${parseErrors.length} file(s) due to parse errors`);
  }
  log(`Found ${declarations.length} exported functions/components`);

  log("Computing call graph...");
  const callGraph = findCallers(declarations, program, rootDir, getTsConfigForFile, barrelCache);
  const totalCalls = callGraph.reduce((sum, item) => sum + item.callers.length, 0);
  const totalDependents = callGraph.reduce((sum, item) => sum + item.dependents.length, 0);

  const jsonGraph = {
    stats: {
      totalFiles: files.length,
      totalDeclarations: declarations.length,
      totalCalls,
      totalDependents,
      parseErrors: parseErrors.length > 0 ? parseErrors : undefined,
    },
    functions: callGraph.map((item) => ({
      name: item.declaration.name,
      type: item.declaration.type,
      file: item.declaration.file,
      line: item.declaration.line,
      callers: item.callers.map((c) => ({ file: c.file, line: c.line })),
      dependents: item.dependents.map((d) => ({ file: d.file, line: d.line })),
    })),
    reverse: buildReverseIndex(callGraph),
  };

  const outputPath = writeArtifact(rootDir, config.outputs.graph, jsonGraph);
  log(`Graph saved: ${config.outputs.graph}`);

  return { outputPath, graph: jsonGraph, files, declarations };
}
