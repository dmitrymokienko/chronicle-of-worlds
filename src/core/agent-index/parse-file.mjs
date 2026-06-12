import path from "node:path";
import ts from "typescript";
import { resolvePreset } from "../../presets/index.mjs";
import { getCalleeName } from "../callee-name.mjs";

/**
 * @param {string} name
 */
export function getSymbolKind(name) {
  if (name.startsWith("use") && name.length > 3 && name[3] === name[3].toUpperCase()) return "Hook";
  if (name[0] === name[0].toUpperCase() && name[0] !== "_") return "Component";
  return "Function";
}

/**
 * @param {import('../../config/defaults.mjs').TFrameworkConfig} framework
 * @param {string | null} callee
 */
function getFrameworkKind(framework, callee) {
  if (!callee) return null;
  const serverFn = framework.serverFnCallee ?? "createServerFn";
  const routeFn = framework.routeCallee ?? "createFileRoute";
  if (callee.startsWith(serverFn)) return "ServerFunction";
  if (callee.startsWith(routeFn)) return "Route";
  if (callee === "forwardRef" || callee === "React.forwardRef") return "Component";
  if (callee === "memo" || callee === "React.memo") return "Component";
  return null;
}

/**
 * @param {import('typescript').SourceFile} sourceFile
 * @param {string} fileName
 * @param {string} rootDir
 * @param {import('../../config/defaults.mjs').TChronicleConfig} config
 */
export function parseFile(sourceFile, fileName, rootDir, config) {
  const symbols = [];
  const relativePath = path.relative(rootDir, fileName);
  const apps = config.slice.apps ?? [];
  const { getSliceId, getSegment } = resolvePreset(config);
  const sliceId = getSliceId(fileName, rootDir);
  const segment = getSegment(fileName, sliceId, rootDir, apps);
  const localDecls = new Map();

  ts.forEachChild(sourceFile, function visit(node) {
    if (ts.isFunctionDeclaration(node) && node.name) {
      if (node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
        symbols.push({
          name: node.name.text,
          kind: getSymbolKind(node.name.text),
          file: relativePath,
          line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
          sliceId,
        });
      } else {
        localDecls.set(node.name.text, {
          kind: getSymbolKind(node.name.text),
          line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        });
      }
    }

    if (ts.isVariableStatement(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          const name = decl.name.text;
          const line = ts.getLineAndCharacterOfPosition(sourceFile, decl.name.getStart(sourceFile)).line + 1;
          let kind = "Variable";

          if (decl.initializer) {
            if (ts.isArrowFunction(decl.initializer) || ts.isFunctionExpression(decl.initializer)) {
              kind = getSymbolKind(name);
            } else if (ts.isCallExpression(decl.initializer)) {
              const callee = getCalleeName(decl.initializer);
              kind = getFrameworkKind(config.framework, callee) ?? kind;
            }
          }

          symbols.push({ name, kind, file: relativePath, line, sliceId });
        }
      }
    }

    if (ts.isTypeAliasDeclaration(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      symbols.push({
        name: node.name.text,
        kind: "Type",
        file: relativePath,
        line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        sliceId,
      });
    }

    if (ts.isInterfaceDeclaration(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      symbols.push({
        name: node.name.text,
        kind: "Interface",
        file: relativePath,
        line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        sliceId,
      });
    }

    if (ts.isEnumDeclaration(node) && node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      symbols.push({
        name: node.name.text,
        kind: "Enum",
        file: relativePath,
        line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        sliceId,
      });
    }

    if (
      ts.isClassDeclaration(node) &&
      node.name &&
      node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)
    ) {
      symbols.push({
        name: node.name.text,
        kind: "Class",
        file: relativePath,
        line: ts.getLineAndCharacterOfPosition(sourceFile, node.name.getStart(sourceFile)).line + 1,
        sliceId,
      });
    }

    if (ts.isVariableStatement(node) && !node.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) {
      for (const decl of node.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) {
          localDecls.set(decl.name.text, {
            kind: "Variable",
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
        if (localDecls.has(name)) {
          const info = localDecls.get(name);
          symbols.push({
            name,
            kind: info.kind,
            file: relativePath,
            line: info.line,
            sliceId,
          });
        }
      }
    }
  });

  return { symbols, segment, sliceId };
}
