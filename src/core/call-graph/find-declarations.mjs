import path from "node:path";
import ts from "typescript";
import { getCalleeName } from "../callee-name.mjs";

/**
 * @param {string} name
 */
function getPreciseType(name) {
  if (name.startsWith("use")) return "Hook";
  if (name[0] === name[0].toUpperCase() && name[0] !== "_") return "Component";
  return "Function";
}

/**
 * @param {import('../../config/defaults.mjs').TFrameworkConfig} framework
 * @param {string | null} calleeName
 */
function getFrameworkType(framework, calleeName) {
  if (!calleeName) return null;
  const serverFn = framework.serverFnCallee ?? "createServerFn";
  const routeFn = framework.routeCallee ?? "createFileRoute";
  if (calleeName.startsWith(serverFn) || calleeName === serverFn) return "ServerFunction";
  if (calleeName.startsWith(routeFn) || calleeName === routeFn) return "Route";
  if (calleeName === "forwardRef" || calleeName === "React.forwardRef") return "Component";
  if (calleeName === "memo" || calleeName === "React.memo") return "Component";
  return null;
}

/**
 * @param {import('typescript').SourceFile} sourceFile
 * @param {string} fileName
 * @param {string} rootDir
 * @param {import('../../config/defaults.mjs').TFrameworkConfig} framework
 */
export function findDeclarations(sourceFile, fileName, rootDir, framework = {}) {
  const declarations = [];
  const relativePath = path.relative(rootDir, fileName);
  const localDeclarations = new Map();

  ts.forEachChild(sourceFile, function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name) {
      const isExported = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
      if (isExported) {
        const isDefault = node.modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword);
        const name = node.name.text;
        const preciseType = getPreciseType(name);
        declarations.push({
          name,
          file: relativePath,
          absolutePath: fileName,
          line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
          type: isDefault ? "DefaultFunction" : preciseType,
        });
      } else {
        localDeclarations.set(node.name.text, {
          line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        });
      }
    }

    if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name) && decl.initializer) {
          const name = decl.name.text;
          const line = ts.getLineAndCharacterOfPosition(sourceFile, decl.name.getStart(sourceFile)).line + 1;
          const isArrow = ts.isArrowFunction(decl.initializer);
          const isFuncExpr = ts.isFunctionExpression(decl.initializer);

          if (isArrow || isFuncExpr) {
            const preciseType = getPreciseType(name);
            declarations.push({
              name,
              file: relativePath,
              absolutePath: fileName,
              line,
              type: isArrow ? (preciseType === "Function" ? "ArrowFunction" : preciseType) : "FunctionExpression",
            });
          } else if (ts.isCallExpression(decl.initializer)) {
            const calleeName = getCalleeName(decl.initializer);
            const frameworkType = getFrameworkType(framework, calleeName);
            if (frameworkType) {
              declarations.push({
                name,
                file: relativePath,
                absolutePath: fileName,
                line,
                type: frameworkType,
              });
            }
          }
        }
      }
    }

    if (ts.isVariableStatement(node) && !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          localDeclarations.set(decl.name.text, {
            line: ts.getLineAndCharacterOfPosition(sourceFile, decl.name.getStart(sourceFile)).line + 1,
          });
        }
      }
    }

    ts.forEachChild(node, visit);
  });

  ts.forEachChild(sourceFile, function visit(node) {
    if (
      ts.isExportDeclaration(node) &&
      node.exportClause &&
      ts.isNamedExports(node.exportClause) &&
      !node.moduleSpecifier
    ) {
      for (const elem of node.exportClause.elements) {
        const name = elem.name.text;
        if (localDeclarations.has(name)) {
          const preciseType = getPreciseType(name);
          declarations.push({
            name,
            file: relativePath,
            absolutePath: fileName,
            line: localDeclarations.get(name).line,
            type: preciseType,
          });
        }
      }
    }
  });

  return declarations;
}
