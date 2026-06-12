import fs from "node:fs";
import path from "node:path";

const ALLOWED_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs"]);

/**
 * @param {string} dir
 * @param {string[]} fileList
 */
function collectFilesRecursive(dir, fileList) {
  for (const file of fs.readdirSync(dir)) {
    const filePath = path.join(dir, file);
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      collectFilesRecursive(filePath, fileList);
    } else if (ALLOWED_EXTENSIONS.has(path.extname(filePath))) {
      fileList.push(filePath);
    }
  }
}

/**
 * @param {import('../config/defaults.mjs').TChronicleConfig} config
 * @param {string} rootDir
 * @returns {string[]}
 */
export function collectSourceFiles(config, rootDir) {
  const files = [];
  const exclude = new Set(config.exclude ?? []);

  for (const workspace of config.workspaces) {
    const parentPath = path.join(rootDir, workspace.root);
    if (!fs.existsSync(parentPath)) continue;

    for (const subdir of fs.readdirSync(parentPath)) {
      if (exclude.has(subdir)) continue;

      const subdirPath = path.join(parentPath, subdir);
      if (!fs.statSync(subdirPath).isDirectory()) continue;

      const srcPath = path.join(subdirPath, workspace.src);
      if (fs.existsSync(srcPath) && fs.statSync(srcPath).isDirectory()) {
        collectFilesRecursive(srcPath, files);
      }
    }
  }

  return files;
}

export { ALLOWED_EXTENSIONS };
