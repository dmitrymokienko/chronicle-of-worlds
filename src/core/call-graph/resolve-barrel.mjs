import path from "node:path";
import ts from "typescript";

/**
 * @param {import('typescript').Program} program
 * @param {string} filePath
 * @param {string} exportName
 * @param {string} rootDir
 * @param {(filePath: string) => import('typescript').ParsedCommandLine | null} getTsConfigForFile
 * @param {Map<string, { file: string, name: string } | null>} barrelCache
 * @param {Set<string>} [visited]
 * @returns {{ file: string, name: string } | null}
 */
export function resolveBarrel(
  program,
  filePath,
  exportName,
  rootDir,
  getTsConfigForFile,
  barrelCache,
  visited = new Set(),
) {
  const cacheKey = `${filePath}:${exportName}`;
  if (barrelCache.has(cacheKey)) {
    return barrelCache.get(cacheKey) ?? null;
  }

  const visitKey = `${filePath}:${exportName}`;
  if (visited.has(visitKey)) {
    barrelCache.set(cacheKey, null);
    return null;
  }
  visited.add(visitKey);

  const sourceFile = program.getSourceFile(filePath);
  if (!sourceFile) {
    barrelCache.set(cacheKey, null);
    return null;
  }

  for (const statement of sourceFile.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const elem of statement.exportClause.elements) {
        if (elem.name.text === exportName) {
          const originalName = elem.propertyName ? elem.propertyName.text : exportName;

          if (statement.moduleSpecifier) {
            const moduleName = statement.moduleSpecifier.text;
            const config = getTsConfigForFile(filePath);
            const resolved = ts.resolveModuleName(moduleName, filePath, config?.options || {}, ts.sys);
            if (resolved.resolvedModule) {
              const nextPath = resolved.resolvedModule.resolvedFileName;
              if (nextPath.includes("/node_modules/")) {
                barrelCache.set(cacheKey, null);
                return null;
              }
              const result = resolveBarrel(
                program,
                nextPath,
                originalName,
                rootDir,
                getTsConfigForFile,
                barrelCache,
                visited,
              );
              barrelCache.set(cacheKey, result);
              return result;
            }
          }
        }
      }
    }
  }

  for (const statement of sourceFile.statements) {
    if (ts.isExportDeclaration(statement) && !statement.exportClause && statement.moduleSpecifier) {
      const moduleName = statement.moduleSpecifier.text;
      const config = getTsConfigForFile(filePath);
      const resolved = ts.resolveModuleName(moduleName, filePath, config?.options || {}, ts.sys);
      if (resolved.resolvedModule) {
        const nextPath = resolved.resolvedModule.resolvedFileName;
        if (nextPath.includes("/node_modules/")) continue;
        const result = resolveBarrel(program, nextPath, exportName, rootDir, getTsConfigForFile, barrelCache, visited);
        if (result) {
          barrelCache.set(cacheKey, result);
          return result;
        }
      }
    }
  }

  let isLocalExport = false;
  for (const statement of sourceFile.statements) {
    if (ts.isExportDeclaration(statement) && statement.exportClause && ts.isNamedExports(statement.exportClause)) {
      for (const elem of statement.exportClause.elements) {
        if (elem.name.text === exportName) {
          isLocalExport = true;
          break;
        }
      }
    }
  }

  if (isLocalExport) {
    for (const statement of sourceFile.statements) {
      if (ts.isImportDeclaration(statement) && statement.importClause) {
        const moduleName = statement.moduleSpecifier.text;
        const config = getTsConfigForFile(filePath);
        const resolved = ts.resolveModuleName(moduleName, filePath, config?.options || {}, ts.sys);
        if (!resolved.resolvedModule) continue;

        const nextPath = resolved.resolvedModule.resolvedFileName;
        if (nextPath.includes("/node_modules/")) continue;

        if (statement.importClause.namedBindings && ts.isNamedImports(statement.importClause.namedBindings)) {
          for (const elem of statement.importClause.namedBindings.elements) {
            const localName = elem.name.text;
            const originalName = elem.propertyName ? elem.propertyName.text : localName;
            if (localName === exportName) {
              const result = resolveBarrel(
                program,
                nextPath,
                originalName,
                rootDir,
                getTsConfigForFile,
                barrelCache,
                visited,
              );
              barrelCache.set(cacheKey, result);
              return result;
            }
          }
        }
      }
    }
  }

  let foundLocal = false;
  ts.forEachChild(sourceFile, function visit(node) {
    if (foundLocal) return;
    if (ts.isFunctionDeclaration(node) && node.name?.text === exportName) {
      foundLocal = true;
    } else if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.name.text === exportName) {
          foundLocal = true;
          break;
        }
      }
    }
  });

  if (foundLocal) {
    const result = { file: path.relative(rootDir, filePath), name: exportName };
    barrelCache.set(cacheKey, result);
    return result;
  }

  barrelCache.set(cacheKey, null);
  return null;
}
