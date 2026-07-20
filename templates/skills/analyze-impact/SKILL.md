---
name: analyze-impact
description: Use when refactoring, modifying function signatures, changing hooks, or editing components to perform blast radius impact assessment via Chronicle of Worlds call graph.
---

# Analyze Impact using the Call Graph

## Overview
Before modifying exports, evaluate **Blast Radius** using the Call Graph.

📄 `graph.json` (in the same directory as this `SKILL.md`) — **local / gitignored**.
If missing: `chronicle graph && chronicle index`.

---

## Required Workflow

### Stage 1: Pre-Work Analysis (BEFORE coding)
1. **Query impact first:** `chronicle query impact <SymbolName>` (or MCP `query_impact`)
2. **Filter duplicates:** `--file`, `--slice`, or `--app` (slice/app filters also need the **index**)
3. **Regenerate on demand:** when artifacts are missing or stale mid-session

### Stage 2: Implementation
Follow project architecture rules.

### Stage 3: Post-Work
Hooks regenerate artifacts locally (pre-commit on `*.ts`/`*.tsx`, plus
`post-merge` / `post-checkout`). Mid-session: `chronicle graph && chronicle index` if needed.

---

## Quick Reference

| Action | Command |
| :--- | :--- |
| **Query impact** | `chronicle query impact <name>` |
| **Query with filter** | `chronicle query impact <name> --file <path>` |
| **Query file deps** | `chronicle query file <path>` |
| **Regenerate** | `chronicle graph && chronicle index` |

---

## Common Mistakes
- ❌ Reading entire `graph.json` — use `chronicle query` / MCP instead
- ❌ Regenerating before every edit — query first, regenerate on demand
- ❌ Ignoring duplicate symbol names — use filters
- ❌ Expecting artifacts in git — they are local; restore with one command
- ❌ Using `--slice`/`--app` on impact without an index artifact
