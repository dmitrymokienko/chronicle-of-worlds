import path from "node:path";
import ts from "typescript";
import { resolveBarrel } from "./resolve-barrel.mjs";

const SITE_KEY_SEP = "\0";

/**
 * @param {string} file
 * @param {number} line
 */
function makeSiteKey(file, line) {
  return `${file}${SITE_KEY_SEP}${line}`;
}

/**
 * @param {string} siteKey
 * @returns {{ file: string, line: number }}
 */
export function parseSiteKey(siteKey) {
  const sepIndex = siteKey.lastIndexOf(SITE_KEY_SEP);
  if (sepIndex === -1) {
    return { file: siteKey, line: 0 };
  }
  return {
    file: siteKey.slice(0, sepIndex),
    line: Number.parseInt(siteKey.slice(sepIndex + 1), 10),
  };
}

/**
 * @param {Array<{ file: string, name: string }>} declarations
 * @param {import('typescript').Program} program
 * @param {string} rootDir
 * @param {(filePath: string) => import('typescript').ParsedCommandLine | null} getTsConfigForFile
 * @param {Map<string, { file: string, name: string } | null>} [barrelCache]
 */
export function findCallers(declarations, program, rootDir, getTsConfigForFile, barrelCache = new Map()) {
  const declarationKeys = new Set();
  for (const decl of declarations) {
    declarationKeys.add(`${decl.file}:${decl.name}`);
  }

  const callersMap = new Map();
  const dependentsMap = new Map();

  for (const fileName of program.getRootFileNames()) {
    const sourceFile = program.getSourceFile(fileName);
    if (!sourceFile) continue;

    const relativePath = path.relative(rootDir, fileName);
    const config = getTsConfigForFile(fileName);
    const imports = new Map();
    const namespaceImports = new Map();

    function recordDependent(resolvedSymbol, positionNode) {
      const declKey = `${resolvedSymbol.file}:${resolvedSymbol.name}`;
      if (!declarationKeys.has(declKey)) return;
      const lineNum = ts.getLineAndCharacterOfPosition(sourceFile, positionNode.getStart(sourceFile)).line + 1;
      if (!dependentsMap.has(declKey)) {
        dependentsMap.set(declKey, new Set());
      }
      dependentsMap.get(declKey).add(makeSiteKey(relativePath, lineNum));
    }

    function recordCaller(resolvedSymbol, positionNode) {
      const declKey = `${resolvedSymbol.file}:${resolvedSymbol.name}`;
      if (!declarationKeys.has(declKey)) return;
      const lineNum = ts.getLineAndCharacterOfPosition(sourceFile, positionNode.getStart(sourceFile)).line + 1;
      if (!callersMap.has(declKey)) {
        callersMap.set(declKey, new Set());
      }
      callersMap.get(declKey).add(makeSiteKey(relativePath, lineNum));
    }

    function resolveNamespaceMember(namespaceName, memberName) {
      const modulePath = namespaceImports.get(namespaceName);
      if (!modulePath) return null;
      return resolveBarrel(program, modulePath, memberName, rootDir, getTsConfigForFile, barrelCache);
    }

    ts.forEachChild(sourceFile, function visit(node) {
      if (ts.isImportDeclaration(node) && node.importClause && ts.isStringLiteral(node.moduleSpecifier)) {
        const moduleName = node.moduleSpecifier.text;
        const resolved = ts.resolveModuleName(moduleName, fileName, config?.options || {}, ts.sys);
        if (!resolved.resolvedModule) return;

        const sourceFilePath = resolved.resolvedModule.resolvedFileName;
        if (sourceFilePath.includes("/node_modules/")) return;

        if (node.importClause.namedBindings && ts.isNamespaceImport(node.importClause.namedBindings)) {
          namespaceImports.set(node.importClause.namedBindings.name.text, sourceFilePath);
        }

        if (node.importClause.namedBindings && ts.isNamedImports(node.importClause.namedBindings)) {
          for (const elem of node.importClause.namedBindings.elements) {
            const localName = elem.name.text;
            const originalName = elem.propertyName ? elem.propertyName.text : localName;

            const resolvedSymbol = resolveBarrel(
              program,
              sourceFilePath,
              originalName,
              rootDir,
              getTsConfigForFile,
              barrelCache,
            );
            if (resolvedSymbol) {
              imports.set(localName, resolvedSymbol);
              recordDependent(resolvedSymbol, elem);
            }
          }
        }

        if (node.importClause.name) {
          const localName = node.importClause.name.text;
          const resolvedSymbol = resolveBarrel(
            program,
            sourceFilePath,
            "default",
            rootDir,
            getTsConfigForFile,
            barrelCache,
          );
          if (resolvedSymbol) {
            imports.set(localName, resolvedSymbol);
            recordDependent(resolvedSymbol, node.importClause.name);
          }
        }
      }
      ts.forEachChild(node, visit);
    });

    function collectCalls(node) {
      let identifier = null;
      let namespaceAccess = null;

      if (ts.isCallExpression(node) && ts.isIdentifier(node.expression)) {
        identifier = node.expression;
      } else if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
        namespaceAccess = node.expression;
      } else if (ts.isJsxOpeningElement(node) && ts.isIdentifier(node.tagName)) {
        identifier = node.tagName;
      } else if (ts.isJsxOpeningElement(node) && ts.isPropertyAccessExpression(node.tagName)) {
        namespaceAccess = node.tagName;
      } else if (ts.isJsxSelfClosingElement(node) && ts.isIdentifier(node.tagName)) {
        identifier = node.tagName;
      } else if (ts.isJsxSelfClosingElement(node) && ts.isPropertyAccessExpression(node.tagName)) {
        namespaceAccess = node.tagName;
      }

      if (identifier && imports.has(identifier.text)) {
        recordCaller(imports.get(identifier.text), identifier);
      }

      if (namespaceAccess && ts.isIdentifier(namespaceAccess.expression) && ts.isIdentifier(namespaceAccess.name)) {
        const resolved = resolveNamespaceMember(namespaceAccess.expression.text, namespaceAccess.name.text);
        if (resolved) {
          recordCaller(resolved, namespaceAccess.name);
        }
      }

      ts.forEachChild(node, collectCalls);
    }

    collectCalls(sourceFile);
  }

  const callGraph = [];
  for (const decl of declarations) {
    const declKey = `${decl.file}:${decl.name}`;
    const callerSet = callersMap.get(declKey);
    const dependentSet = dependentsMap.get(declKey);
    const callers = [];
    if (callerSet) {
      for (const callerKey of callerSet) {
        callers.push(parseSiteKey(callerKey));
      }
      callers.sort((a, b) => {
        if (a.file !== b.file) return a.file.localeCompare(b.file);
        return a.line - b.line;
      });
    }
    const dependents = [];
    if (dependentSet) {
      for (const depKey of dependentSet) {
        dependents.push(parseSiteKey(depKey));
      }
      dependents.sort((a, b) => {
        if (a.file !== b.file) return a.file.localeCompare(b.file);
        return a.line - b.line;
      });
    }

    callGraph.push({ declaration: decl, callers, dependents });
  }

  return callGraph;
}
