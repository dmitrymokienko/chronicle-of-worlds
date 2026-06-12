import fs from "node:fs";
import path from "node:path";

/**
 * @param {string} rootDir
 * @param {string} relativePath
 * @param {unknown} data
 */
export function writeArtifact(rootDir, relativePath, data) {
  const outputPath = path.join(rootDir, relativePath);
  const outputDir = path.dirname(outputPath);
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  const tmpPath = `${outputPath}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), "utf-8");
  fs.renameSync(tmpPath, outputPath);
  return outputPath;
}
