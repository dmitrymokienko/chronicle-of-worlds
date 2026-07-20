---
name: agent-navigation
description: Use when finding files, symbols, slices, or understanding project structure. Replaces manual directory traversal with targeted Chronicle lookups.
---

# Agent Navigation Index

## Overview
Flat symbol map and slice directory for FSD solo projects and monorepos.

📄 `index.json` (adjacent to this skill) — **local / gitignored**.
If missing: `chronicle graph && chronicle index`.

---

## Primary Workflow

```bash
chronicle query symbol useAuth
chronicle query symbol LoginButton --slice platform/entities/auth
chronicle query symbol LoginButton --app platform
chronicle query slice platform/entities/auth
```

Prefer MCP `query_symbol` / `query_slice` when available. Use grep on `index.json` only as fallback.

---

## Quick Reference

| Action | Command |
| :--- | :--- |
| **Query symbol** | `chronicle query symbol <name>` |
| **Query slice** | `chronicle query slice <sliceId>` |
| **Filter duplicates** | `--slice`, `--app`, `--file` |
| **Regenerate** | `chronicle graph && chronicle index` |

---

## Common Mistakes
- ❌ Barrel hopping without querying symbol first
- ❌ Assuming symbol uniqueness — check `sliceId`
- ❌ Expecting artifacts in git — they are local; restore with one command
- ❌ Loading the entire `index.json` into context — query instead
