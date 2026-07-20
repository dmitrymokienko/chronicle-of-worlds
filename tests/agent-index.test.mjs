import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import {
  getSliceId,
  getSegment,
  getSymbolKind,
  parseFile,
  createTsConfigResolver,
  resolvePreset,
} from '../src/index.mjs';
import { getSliceId as soloGetSliceId, getSegment as soloGetSegment, getSliceDirPath as soloGetSliceDirPath } from '../src/presets/fsd-solo.mjs';

const TEMP_TEST_DIR = path.join(import.meta.dirname, '__temp_agent_index__');
const ROOT_DIR = process.cwd();

function createProgramFromCode(code, fileName = 'test.ts') {
  const fullPath = path.join(TEMP_TEST_DIR, fileName);
  fs.mkdirSync(path.dirname(fullPath), { recursive: true });
  fs.writeFileSync(fullPath, code, 'utf-8');
  return ts.createProgram([fullPath], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    jsx: ts.JsxEmit.ReactJSX,
  });
}

function createTempApp(appName, files) {
  const appDir = path.join(TEMP_TEST_DIR, 'apps', appName);
  fs.mkdirSync(path.join(appDir, 'src'), { recursive: true });

  fs.writeFileSync(
    path.join(appDir, 'tsconfig.json'),
    JSON.stringify({
      include: ['**/*.ts', '**/*.tsx'],
      compilerOptions: {
        target: 'ES2022',
        module: 'ESNext',
        jsx: 'react-jsx',
        moduleResolution: 'bundler',
        paths: { '~/*': ['./src/*'] },
      },
    }),
    'utf-8',
  );

  for (const [relPath, content] of Object.entries(files)) {
    const fullPath = path.join(appDir, 'src', relPath);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, content, 'utf-8');
  }

  return appDir;
}

const defaultConfig = {
  slice: { apps: ['platform', 'landing', 'pwa'] },
  framework: { serverFnCallee: 'createServerFn', routeCallee: 'createFileRoute' },
};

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

test('getSliceId: should extract sliceId from app paths', () => {
  assert.equal(getSliceId(path.join(ROOT_DIR, 'apps/platform/src/entities/auth/lib/use-auth.ts'), ROOT_DIR), 'platform/entities/auth');
  assert.equal(getSliceId(path.join(ROOT_DIR, 'apps/pwa/src/pages/android/ui/page.tsx'), ROOT_DIR), 'pwa/pages/android');
});

test('getSliceId: should extract sliceId from package paths', () => {
  assert.equal(getSliceId(path.join(ROOT_DIR, 'packages/shared/src/lib/utils.ts'), ROOT_DIR), 'shared/lib');
});

test('getSegment: should extract segment from slice path', () => {
  const filePath = path.join(ROOT_DIR, 'apps/platform/src/entities/auth/lib/use-auth.ts');
  assert.equal(getSegment(filePath, 'platform/entities/auth', ROOT_DIR, ['platform', 'landing', 'pwa']), 'lib');
});

test('getSliceId: should return null for files directly under app/package src root', () => {
  assert.equal(getSliceId(path.join(ROOT_DIR, 'apps/platform/src/router.tsx'), ROOT_DIR), null);
  assert.equal(getSliceId(path.join(ROOT_DIR, 'apps/landing/src/routeTree.gen.ts'), ROOT_DIR), null);
  assert.equal(getSliceId(path.join(ROOT_DIR, 'packages/ghost-dialog/src/Provider.tsx'), ROOT_DIR), null);
});

test('getSliceId: should keep sliceId for nested FSD paths (regression)', () => {
  assert.equal(getSliceId(path.join(ROOT_DIR, 'apps/platform/src/features/auth/lib/use-auth.ts'), ROOT_DIR), 'platform/features/auth');
});

test('getSegment: should filter out file-name segments containing dots', () => {
  const apps = ['platform', 'landing', 'pwa'];
  assert.equal(getSegment(path.join(ROOT_DIR, 'apps/platform/src/entities/auth/lib/use-auth.ts'), 'platform/entities/auth', ROOT_DIR, apps), 'lib');
  assert.equal(getSegment(path.join(ROOT_DIR, 'apps/platform/src/entities/auth/index.ts'), 'platform/entities/auth', ROOT_DIR, apps), null);
  assert.equal(getSegment(path.join(ROOT_DIR, 'apps/platform/src/pages/not-found/404.tsx'), 'platform/pages/not-found', ROOT_DIR, apps), null);
  assert.equal(getSegment(path.join(ROOT_DIR, 'packages/shared/src/lib/utils.ts'), 'shared/lib', ROOT_DIR, apps), null);
});

test('fsd-solo getSliceId: should extract sliceId from solo paths', () => {
  const root = '/project';
  assert.equal(soloGetSliceId(path.join(root, 'src/entities/auth/lib/use-auth.ts'), root), 'entities/auth');
  assert.equal(soloGetSliceId(path.join(root, 'src/shared/ui/button.tsx'), root), 'shared/ui');
  assert.equal(soloGetSliceId(path.join(root, 'src/app/index.ts'), root), 'app');
  assert.equal(soloGetSliceId(path.join(root, 'src/features/search/ui/search-bar.tsx'), root), 'features/search');
  assert.equal(soloGetSliceId(path.join(root, 'other/entities/auth/lib/file.ts'), root), null);
});

test('fsd-solo getSegment: should extract segment', () => {
  const root = '/project';
  const filePath = path.join(root, 'src/entities/auth/lib/use-auth.ts');
  assert.equal(soloGetSegment(filePath, 'entities/auth', root), 'lib');
  assert.equal(soloGetSegment(path.join(root, 'src/shared/ui/button.tsx'), 'shared/ui', root), null);
  assert.equal(soloGetSegment(path.join(root, 'src/shared/ui/primitives/button.tsx'), 'shared/ui', root), 'primitives');
});

test('fsd-solo getSliceDirPath: should map sliceId to directory', () => {
  assert.equal(soloGetSliceDirPath('entities/auth'), path.join('src', 'entities', 'auth'));
  assert.equal(soloGetSliceDirPath('shared/ui'), path.join('src', 'shared', 'ui'));
  assert.equal(soloGetSliceDirPath('app'), path.join('src', 'app'));
});

test('resolvePreset: fsd-solo preset returns solo functions', () => {
  const config = { slice: { preset: 'fsd-solo' }, imports: {}, framework: {}, workspaces: [], outputs: { graph: 'g.json', index: 'i.json' }, query: {} };
  const preset = resolvePreset(config);
  const root = '/project';
  assert.equal(preset.getSliceId(path.join(root, 'src/entities/auth/lib/file.ts'), root), 'entities/auth');
  assert.equal(preset.getSliceDirPath('entities/auth'), path.join('src', 'entities', 'auth'));
});

test('resolvePreset: fsd-monorepo preset returns monorepo functions', () => {
  const config = { slice: { preset: 'fsd-monorepo', apps: ['platform'] }, imports: {}, framework: {}, workspaces: [], outputs: { graph: 'g.json', index: 'i.json' }, query: {} };
  const preset = resolvePreset(config);
  const root = '/project';
  assert.equal(preset.getSliceId(path.join(root, 'apps/platform/src/entities/auth/lib/file.ts'), root), 'platform/entities/auth');
  assert.equal(preset.getSliceDirPath('platform/entities/auth', ['platform']), path.join('apps', 'platform', 'src', 'entities', 'auth'));
});

test('getSymbolKind: should identify hooks and components', () => {
  assert.equal(getSymbolKind('useAuth'), 'Hook');
  assert.equal(getSymbolKind('Button'), 'Component');
  assert.equal(getSymbolKind('cn'), 'Function');
});

test('parseFile: should parse export function declarations', () => {
  const code = 'export function myHelper() { return true; }';
  const program = createProgramFromCode(code, 'func.ts');
  const filePath = path.join(TEMP_TEST_DIR, 'func.ts');
  const sourceFile = program.getSourceFile(filePath);
  const result = parseFile(sourceFile, filePath, TEMP_TEST_DIR, defaultConfig);

  assert.equal(result.symbols.length, 1);
  assert.equal(result.symbols[0].name, 'myHelper');
});

test('getTsConfigForFile: should find nearest tsconfig.json', () => {
  const appDir = createTempApp('cfgtest', { 'pages/page.ts': 'export const x = 1;' });
  const pageFile = path.join(appDir, 'src', 'pages', 'page.ts');
  const { getTsConfigForFile } = createTsConfigResolver(appDir);
  const config = getTsConfigForFile(pageFile);

  assert.ok(config);
  assert.deepEqual(config.options.paths['~/*'], ['./src/*']);
});
