# Chronicle of Worlds — Agent Rules

Use these rules when navigating or modifying code in a project that uses Chronicle of Worlds.

## Artifacts

| Artifact | Typical path | Use for |
|----------|--------------|---------|
| Agent index | `outputs.index` in `chronicle.config.json` | Finding files, symbols, slices |
| Call graph | `outputs.graph` | Blast radius before refactors |

Load skills from `.kimi/skills/agent-navigation` and `.kimi/skills/analyze-impact` when present.

## When to use what

| Task | Tool |
|------|------|
| "Where is `useAuth` defined?" | `chronicle query symbol useAuth` |
| "What is in slice `platform/entities/auth`?" | `chronicle query slice platform/entities/auth` |
| "What breaks if I change `Button`?" | `chronicle query impact Button --file <path>` |
| "Who imports this file?" | `chronicle query file apps/.../page.tsx` |

**Index** = navigation. **Graph** = impact analysis.

## Query tools (preferred order)

1. **Cursor MCP** (`chronicle` server in `.cursor/mcp.json`): `query_symbol`, `query_impact`, `query_slice`, `query_file`
2. **Kimi plugin:** same tool names via `.kimi/plugins/gp-frontend-tools`
3. **CLI:** `pnpm query <command> <arg> [options]`

### Disambiguation filters (symbol, impact)

```bash
chronicle query impact Button --file packages/shared/src/ui/primitives/button.tsx
chronicle query symbol LoginButton --slice platform/entities/auth
chronicle query symbol LoginButton --app platform
```

## Required workflow for code changes

### Before editing exports

1. Query impact for every export you will change (`query_impact` / `pnpm query impact`)
2. Use `--file`, `--slice`, or `--app` when symbol names are duplicated
3. Regenerate mid-session only if artifacts are stale or missing: `chronicle graph` / `chronicle index`

Artifacts are **local and gitignored**. Hooks regenerate them on pre-commit
(scoped to `*.ts`/`*.tsx`), and after `post-merge` / branch `post-checkout`.
Fresh clone: `chronicle graph && chronicle index`.

## Commands

```bash
chronicle graph
chronicle index
chronicle query symbol <name> [--file|--slice|--app <value>]
chronicle query impact <name> [--file|--slice|--app <value>]
chronicle query slice <sliceId>
chronicle query file <relative-path>
pnpm run generate:chronicle   # graph + index + sync cursor skills
```

## Patterns

- **Query first** — do not load full `graph.json` / `index.json` into context
- **Avoid barrel hopping** — resolve symbols via query
- **Disambiguate duplicates** — always check `sliceId`

## Known limits

- Dynamic imports with variable paths
- Complex re-export chains may be incomplete
- `useServerFn(wrapper)` obscures callee names
- Namespace imports are partially tracked

## Setup in a new repo

```bash
chronicle init
```

Copies `chronicle.config.json` and skill templates.
