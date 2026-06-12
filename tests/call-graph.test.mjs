import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {
  findDeclarations,
  findCallers,
  buildReverseIndex,
  parseSiteKey,
} from '../src/index.mjs';

const TEMP_TEST_DIR = path.join(import.meta.dirname, '__temp_call_graph__');
const ROOT_DIR = process.cwd();

function createProgramFromFiles(files) {
  const filePaths = [];
  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(TEMP_TEST_DIR, relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf-8');
    filePaths.push(fullPath);
  }

  return ts.createProgram(filePaths, {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    allowImportingTsExtensions: true,
    noEmit: true,
    skipLibCheck: true,
  });
}

function createProgramFromCode(code, fileName = 'test.ts') {
  const fullPath = path.join(TEMP_TEST_DIR, fileName);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, code, 'utf-8');
  return ts.createProgram([fullPath], { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext });
}

test.before(() => {
  fs.mkdirSync(TEMP_TEST_DIR, { recursive: true });
});

test.afterEach(() => {
  if (fs.existsSync(TEMP_TEST_DIR)) {
    for (const file of fs.readdirSync(TEMP_TEST_DIR)) {
      fs.rmSync(path.join(TEMP_TEST_DIR, file), { recursive: true, force: true });
    }
  }
});

test.after(() => {
  if (fs.existsSync(TEMP_TEST_DIR)) {
    fs.rmSync(TEMP_TEST_DIR, { recursive: true, force: true });
  }
});

test('findDeclarations: should parse inline named function declarations', () => {
  const code = 'export function myAwesomeHelper() { return true; }';
  const program = createProgramFromCode(code, 'inline-func.ts');
  const filePath = path.join(TEMP_TEST_DIR, 'inline-func.ts');
  const sourceFile = program.getSourceFile(filePath);
  const decls = findDeclarations(sourceFile, filePath, TEMP_TEST_DIR, {});

  assert.equal(decls.length, 1);
  assert.equal(decls[0].name, 'myAwesomeHelper');
  assert.equal(decls[0].type, 'Function');
});

test('findDeclarations: should parse arrow function export declarations', () => {
  const code = 'export const useUserStatus = () => { return "active"; }';
  const program = createProgramFromCode(code, 'arrow-func.ts');
  const filePath = path.join(TEMP_TEST_DIR, 'arrow-func.ts');
  const sourceFile = program.getSourceFile(filePath);
  const decls = findDeclarations(sourceFile, filePath, TEMP_TEST_DIR, {});

  assert.equal(decls.length, 1);
  assert.equal(decls[0].name, 'useUserStatus');
  assert.equal(decls[0].type, 'Hook');
});

test('findDeclarations: should parse createServerFn exports', () => {
  const code = 'export const loginFn = createServerFn({ method: "POST" }).handler(async () => {});';
  const program = createProgramFromCode(code, 'server-fn.ts');
  const filePath = path.join(TEMP_TEST_DIR, 'server-fn.ts');
  const sourceFile = program.getSourceFile(filePath);
  const decls = findDeclarations(sourceFile, filePath, TEMP_TEST_DIR, { serverFnCallee: 'createServerFn' });

  assert.equal(decls.length, 1);
  assert.equal(decls[0].type, 'ServerFunction');
});

test('findCallers: should trace callers correctly', () => {
  const program = createProgramFromFiles({
    'decl.ts': 'export function traceMe() {}',
    'caller.ts': 'import { traceMe } from "./decl";\n\ntraceMe();',
  });

  const declFile = path.join(TEMP_TEST_DIR, 'decl.ts');
  const callerFile = path.join(TEMP_TEST_DIR, 'caller.ts');
  const declSource = program.getSourceFile(declFile);
  const declarations = findDeclarations(declSource, declFile, TEMP_TEST_DIR, {});
  const callGraph = findCallers(declarations, program, TEMP_TEST_DIR, () => null);

  assert.equal(callGraph[0].callers.length, 1);
  assert.equal(callGraph[0].callers[0].file, path.relative(TEMP_TEST_DIR, callerFile));
});

test('findCallers: should trace namespace import callers', () => {
  const program = createProgramFromFiles({
    'decl.ts': 'export function traceMe() {}',
    'caller.ts': 'import * as Decl from "./decl";\n\nDecl.traceMe();',
  });

  const declFile = path.join(TEMP_TEST_DIR, 'decl.ts');
  const declSource = program.getSourceFile(declFile);
  const declarations = findDeclarations(declSource, declFile, TEMP_TEST_DIR, {});
  const callGraph = findCallers(declarations, program, TEMP_TEST_DIR, () => null);

  assert.equal(callGraph[0].callers.length, 1);
});

test('parseSiteKey: should parse file paths that contain colons', () => {
  const siteKey = `C:/Users/foo/bar.ts${'\0'}42`;
  const parsed = parseSiteKey(siteKey);
  assert.equal(parsed.file, 'C:/Users/foo/bar.ts');
  assert.equal(parsed.line, 42);
});

test('buildReverseIndex: should build correct reverse dependency map', () => {
  const callGraph = [
    {
      declaration: { file: 'packages/shared/src/lib/utils.ts', name: 'cn' },
      callers: [
        { file: 'apps/landing/src/page.tsx', line: 5 },
        { file: 'apps/platform/src/page.tsx', line: 10 },
      ],
      dependents: [{ file: 'apps/landing/src/page.tsx', line: 1 }],
    },
  ];

  const reverse = buildReverseIndex(callGraph);
  assert.deepEqual(reverse.callers['apps/landing/src/page.tsx'].sort(), ['packages/shared/src/lib/utils.ts']);
  assert.deepEqual(reverse.callers['apps/platform/src/page.tsx'], ['packages/shared/src/lib/utils.ts']);
});
