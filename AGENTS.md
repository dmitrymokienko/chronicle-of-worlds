# Chronicle of Worlds — Agent Rules

Use these rules when navigating or modifying code in a project that uses Chronicle of Worlds.

## Artifacts

| Artifact | Typical path | Use for |
|----------|--------------|---------|
| Agent index | `outputs.index` in `chronicle.config.json` | Finding files, symbols, slices |
| Call graph | `outputs.graph` | Blast radius before refactors |

Artifacts are **local and gitignored**. Do not expect them in git. If missing or stale:

```bash
chronicle graph && chronicle index
```

Load skills from `.kimi/skills/`, `.cursor/skills/`, `.claude/skills/`, or `.codex/skills/` when present (`agent-navigation`, `analyze-impact`).

## When to use what

| Task | Tool |
|------|------|
| "Where is `useAuth` defined?" | `chronicle query symbol useAuth` |
| "What is in slice `platform/entities/auth`?" | `chronicle query slice platform/entities/auth` |
| "What breaks if I change `Button`?" | `chronicle query impact Button --file <path>` |
| "Who imports this file?" | `chronicle query file apps/.../page.tsx` |

**Index** = navigation. **Graph** = impact analysis.

Prefer MCP tools (`query_symbol`, `query_impact`, `query_slice`, `query_file`) when available; otherwise CLI. Do **not** load full `graph.json` / `index.json` into context.

## Query tools (preferred order)

1. **Cursor / Claude / Codex MCP** (`npx chronicle-mcp`): `query_symbol`, `query_impact`, `query_slice`, `query_file`
2. **Kimi plugin** (`.kimi/plugins/chronicle-of-worlds`): same tool names via `kimi-bridge.mjs`
3. **CLI:** `chronicle query <command> <arg> [options]`

### Disambiguation filters (symbol, impact)

```bash
chronicle query impact Button --file packages/shared/src/ui/primitives/button.tsx
chronicle query symbol LoginButton --slice platform/entities/auth
chronicle query symbol LoginButton --app platform
```

`query impact` with `--slice` or `--app` also needs the **index** artifact (not only the graph).

## Required workflow for code changes

### Before editing exports

1. Query impact for every export you will change (`query_impact` / `chronicle query impact`)
2. Use `--file`, `--slice`, or `--app` when symbol names are duplicated
3. If artifacts are missing or stale mid-session: `chronicle graph && chronicle index`

Hooks regenerate artifacts on pre-commit (scoped to `*.ts`/`*.tsx`), and after `post-merge` / branch `post-checkout`. Fresh clone: `chronicle graph && chronicle index`.

## Commands

```bash
chronicle graph
chronicle index
chronicle query symbol <name> [--file|--slice|--app <value>]
chronicle query impact <name> [--file|--slice|--app <value>]
chronicle query slice <sliceId>
chronicle query file <relative-path>
chronicle init [--preset fsd-solo|fsd-monorepo] [--tools cursor,claude,codex,kimi] [--force] [--no-gitignore]
chronicle --help
chronicle --version
```

Optional project script (if present): `pnpm run generate:chronicle` → usually `chronicle graph && chronicle index` (+ skill sync).

## Patterns

- **Query first** — do not load full `graph.json` / `index.json` into context
- **Avoid barrel hopping** — resolve symbols via query
- **Disambiguate duplicates** — always check `sliceId`
- **Artifacts are local** — missing files → regenerate, do not search git history for JSON

## Known limits

- Dynamic imports with variable paths
- Complex re-export chains may be incomplete
- `useServerFn(wrapper)` obscures callee names
- Namespace imports are partially tracked
- Files directly under app/package `src` (no layer) have no `sliceId`

## Setup in a new repo

```bash
chronicle init --tools cursor,claude
chronicle graph && chronicle index
```

Creates `chronicle.config.json`, MCP/skill adapters, and appends artifact paths to `.gitignore` (unless `--no-gitignore`).
