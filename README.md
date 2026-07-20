<p align="center">
  <img src="https://raw.githubusercontent.com/dmitrymokienko/chronicle-of-worlds/main/assets/Gemini_Generated_Image_mnhipumnhipumnhi.png" alt="chronicle-of-worlds" width="680" />
</p>

# chronicle-of-worlds

**Give your AI agent a map of your FSD codebase.**

AI agents are blind without context. In a Feature-Sliced Design project they waste tokens hopping through barrel exports, guessing blast radius, and re-reading files they already know. `chronicle-of-worlds` generates a precise **call graph** and **symbol index** from your TypeScript source, then serves them as MCP tools — so agents answer "what breaks if I change this?" and "where is this symbol?" in milliseconds without reading a single extra file.

Works with **solo FSD projects** (`src/{layer}/{slice}/...`) and **FSD monorepos** (`apps/*/src/...` + `packages/*/src/...`). Integrates with Cursor, Claude Code, Codex, and Kimi out of the box.

Artifacts are **local and gitignored** — hooks keep them fresh; clones restore them with one command.

```bash
npm install -D chronicle-of-worlds
chronicle init --tools cursor,claude --preset fsd-solo
chronicle graph && chronicle index
chronicle query symbol useAuth
```

---

## What it builds

| Artifact | File | What agents use it for |
|----------|------|------------------------|
| **Call graph** | `graph.json` | Blast-radius analysis — who calls this, who imports it |
| **Agent index** | `index.json` | Symbol → file/line/slice lookup without barrel-hopping |

Both are plain JSON. Agents query them via MCP tools, CLI, or direct JSON grep as fallback. They are **not** committed to git.

---

## Installation

```bash
# npm
npm install -D chronicle-of-worlds

# pnpm
pnpm add -D chronicle-of-worlds

# yarn
yarn add -D chronicle-of-worlds
```

Requires **Node.js ≥ 20**.

---

## Quick start

### Solo FSD project (single app, layers at `src/{layer}/{slice}`)

```bash
chronicle init --preset fsd-solo --tools cursor,claude
# → creates chronicle.config.json with workspaces: [{ root: "src", src: "." }]
# → writes MCP adapters + skills; appends artifact paths to .gitignore
chronicle graph && chronicle index
chronicle query symbol useCurrentUser
```

### FSD monorepo (`apps/*/src` + `packages/*/src`)

```bash
chronicle init --preset fsd-monorepo --tools cursor,codex,kimi
# → creates monorepo config + adapters (Kimi plugin manifest included)
chronicle graph && chronicle index
chronicle query impact Button --slice platform/entities/auth
```

### Useful `init` flags

| Flag | Meaning |
|------|---------|
| `--preset fsd-solo\|fsd-monorepo` | Slice layout (default: `fsd-monorepo`) |
| `--tools cursor,claude,codex,kimi` | Which agent adapters to write (default: `cursor,kimi`) |
| `--workspace-prefixes @org/,pkg-` | Pre-fill `imports.workspacePrefixes` |
| `--force` | Overwrite existing config and skill templates |
| `--no-gitignore` | Skip appending artifact paths to `.gitignore` |

Global flags work **before or after** the command: `--config`, `--cwd`, `-h`/`--help`, `-v`/`--version`.

---

## Configuration

`chronicle.config.json` in the project root. Schema with autocomplete: [`schema/chronicle.config.schema.json`](schema/chronicle.config.schema.json).

### Solo project example

```jsonc
{
  "$schema": "./node_modules/chronicle-of-worlds/schema/chronicle.config.schema.json",
  "workspaces": [{ "root": "src", "src": "." }],
  "slice": { "preset": "fsd-solo" },
  "imports": { "aliasPrefixes": ["@/", "~/"] },
  "outputs": {
    "graph": ".chronicle/analyze-impact/graph.json",
    "index": ".chronicle/agent-navigation/index.json"
  },
  "query": { "artifactRoots": [".chronicle"] }
}
```

### Monorepo example

```jsonc
{
  "$schema": "./node_modules/chronicle-of-worlds/schema/chronicle.config.schema.json",
  "workspaces": [
    { "root": "apps", "src": "src" },
    { "root": "packages", "src": "src" }
  ],
  "exclude": ["tooling", "scripts"],
  "slice": {
    "preset": "fsd-monorepo",
    "apps": ["web", "mobile"]
  },
  "imports": {
    "workspacePrefixes": ["@myorg/"],
    "aliasPrefixes": ["~/"]
  },
  "framework": {
    "serverFnCallee": "createServerFn",
    "routeCallee": "createFileRoute"
  },
  "outputs": {
    "graph": ".chronicle/analyze-impact/graph.json",
    "index": ".chronicle/agent-navigation/index.json"
  },
  "query": { "artifactRoots": [".chronicle"] }
}
```

### All config fields

| Field | Default | Description |
|-------|---------|-------------|
| `workspaces` | `[{root:"apps",src:"src"},{root:"packages",src:"src"}]` | Source roots to scan |
| `exclude` | `[]` | Workspace subdirectory names to skip |
| `slice.preset` | `"fsd-monorepo"` | `"fsd-monorepo"` or `"fsd-solo"` |
| `slice.apps` | `[]` | App names under `apps/` (monorepo only) |
| `imports.workspacePrefixes` | `[]` | Package name prefixes for cross-slice dep tracking (`@org/`, `pkg-`) |
| `imports.aliasPrefixes` | `["~/"]` | Path aliases that resolve within the project |
| `framework.serverFnCallee` | `"createServerFn"` | Marks a function as `ServerFunction` kind |
| `framework.routeCallee` | `"createFileRoute"` | Marks a function as `Route` kind |
| `outputs.graph` | `.chronicle/analyze-impact/graph.json` | Call graph output path |
| `outputs.index` | `.chronicle/agent-navigation/index.json` | Agent index output path |
| `query.artifactRoots` | `[".chronicle"]` | Directories searched when resolving artifact paths |

---

## CLI reference

```bash
# Generate artifacts (local / gitignored)
chronicle graph              # Build call graph  → outputs.graph
chronicle index              # Build agent index → outputs.index

# Query (JSON to stdout)
chronicle query symbol NAME
chronicle query symbol NAME --slice platform/entities/auth
chronicle query symbol NAME --app platform
chronicle query symbol NAME --file src/features/auth/lib/use-auth.ts

chronicle query impact NAME
chronicle query impact NAME --file <path>
# --slice / --app on impact require the index artifact as well

chronicle query slice SLICE_ID
chronicle query file RELATIVE_PATH   # unknown files return an error (not empty success)

# Scaffold
chronicle init
chronicle init --preset fsd-solo --tools cursor,claude --force
chronicle init --workspace-prefixes @myorg/ --no-gitignore

# Meta
chronicle --help
chronicle --version
```

Global options (any position): `--config <path>`, `--cwd <path>`, `-h`/`--help`, `-v`/`--version`.

---

## Agent tool integrations

`chronicle init --tools <list>` writes per-tool config automatically. All tools use the same MCP server via `npx chronicle-mcp`.

### Cursor

Writes `.cursor/mcp.json` and copies skills. Tools: `query_symbol`, `query_impact`, `query_slice`, `query_file` (read-only annotations). Query failures are surfaced as MCP tool errors (`isError: true`).

### Claude Code

Writes project-scoped `.mcp.json`. The server receives the project root via `CHRONICLE_CONFIG` (supports `${CLAUDE_PROJECT_DIR}` expansion). Skills go to `.claude/skills`.

```json
{
  "mcpServers": {
    "chronicle": {
      "type": "stdio",
      "command": "npx",
      "args": ["chronicle-mcp"],
      "env": { "CHRONICLE_CONFIG": "${CLAUDE_PROJECT_DIR:-./}/chronicle.config.json" }
    }
  }
}
```

Invalid existing MCP JSON is backed up to `*.bak` before rewrite.

### Codex

Appends to `.codex/config.toml` and copies skills under `.codex/skills`.

```toml
[mcp_servers.chronicle]
command = "npx"
args = ["chronicle-mcp"]
```

### Kimi Code CLI

Copies skills to `.kimi/skills/` **and** writes `.kimi/plugins/chronicle-of-worlds/plugin.json` pointing at `kimi-bridge.mjs` (no manual plugin wiring).

### Manual MCP (any client)

```bash
npx chronicle-mcp
CHRONICLE_CONFIG=/path/to/chronicle.config.json npx chronicle-mcp
```

---

## MCP tools

All four tools accept optional `file`, `slice_id`, `app` filters for disambiguation when a symbol name is not unique.

| Tool | Input | Returns |
|------|-------|---------|
| `query_symbol` | `name` | File, line, kind, sliceId for the symbol |
| `query_impact` | `name` | All callers and import dependents |
| `query_slice` | `slice_id` | Slice metadata, exports, dependencies |
| `query_file` | `path` | Reverse deps (who calls / imports this file) |

Missing artifacts return a clear error: run `chronicle graph && chronicle index`.

---

## CI / git hooks (gitignore model)

Artifacts are **local and gitignored** (`chronicle init` appends their paths to `.gitignore`). Freshness comes from hooks, not from committing JSON.

```yaml
# lefthook.yml
pre-commit:
  jobs:
    - name: Generate Chronicle artifacts
      glob:
        - "*.{ts,tsx}"
        - "**/*.{ts,tsx}"
      run: chronicle graph && chronicle index

post-merge:
  jobs:
    - name: Regenerate Chronicle artifacts
      run: chronicle graph && chronicle index

post-checkout:
  jobs:
    - name: Regenerate Chronicle artifacts
      # {3} is 1 for branch checkout, 0 for file checkout
      run: |
        if [ "{3}" = "1" ]; then
          chronicle graph && chronicle index
        fi
```

Fresh clone / missing artifacts:

```bash
chronicle graph && chronicle index
```

---

## Programmatic API

```js
import {
  loadConfig,
  generateGraph,
  generateIndex,
  querySymbol,
  queryImpact,
  resolvePreset,
} from 'chronicle-of-worlds';

const { config, rootDir } = loadConfig({ cwd: process.cwd() });

generateGraph({ config, rootDir });
generateIndex({ config, rootDir });

const sym = querySymbol(config, rootDir, 'useAuth');
const impact = queryImpact(config, rootDir, 'Button', { slice: 'platform/shared/ui' });

const { getSliceId, getSegment } = resolvePreset(config);
console.log(getSliceId('/project/src/entities/auth/lib/use-auth.ts', '/project'));
// → "entities/auth"
```

---

## Adding a custom preset

Drop a new file in `src/presets/` exporting `getSliceId`, `getSegment`, `getSliceDirPath`, and register it in `src/presets/index.mjs`. The preset name becomes a valid value for `slice.preset` in config.

---

## Known limitations

- Dynamic imports with variable paths are not tracked
- `export * from` re-export chains may be incomplete
- `import type { T }` (type-only) is not indexed
- `export default` is only partially detected
- Wrapper patterns like `useServerFn(fn)` obscure the callee name
- Namespace imports are partially tracked
- No incremental build — full rescan on every run (planned)
- Files directly under an app/package `src` root (no layer/slice) are not assigned a `sliceId`

---

## Agent rules

See [`AGENTS.md`](AGENTS.md) for the required agent workflow: query before editing exports, disambiguation patterns, known limits, and fallback grep strategy. Skill templates ship under `templates/skills/` and are copied by `chronicle init`.

---

## Changelog (0.2.x)

- **Gitignore model** — artifacts are local; `init` updates `.gitignore`; hooks regenerate on commit/merge/checkout
- **CLI** — `--help` / `--version`; global flags in any position; `init --force`, `--no-gitignore`, `--workspace-prefixes`
- **Kimi** — plugin manifest written automatically
- **Query engine** — safer prototype-key lookups; clearer missing-artifact errors; `query file` errors on unknown paths; impact `--slice`/`--app` requires index
- **MCP** — package version from `package.json`; read-only tool annotations; query errors as `isError`
- **FSD monorepo preset** — ignore file-name segments that look like files (contain `.`) when deriving slice ids
