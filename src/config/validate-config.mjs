/**
 * @typedef {{ errors: string[], warnings: string[] }} TValidationResult
 */

/**
 * @param {unknown} raw
 * @returns {TValidationResult}
 */
export function validateConfig(raw) {
  const errors = [];
  const warnings = [];

  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    errors.push("Config must be a JSON object");
    return { errors, warnings };
  }

  const config = /** @type {Record<string, unknown>} */ (raw);

  if (!Array.isArray(config.workspaces) || config.workspaces.length === 0) {
    errors.push("`workspaces` must be a non-empty array");
  } else {
    for (const [index, workspace] of config.workspaces.entries()) {
      if (!workspace || typeof workspace !== "object") {
        errors.push(`workspaces[${index}] must be an object with root and src`);
        continue;
      }
      const ws = /** @type {Record<string, unknown>} */ (workspace);
      if (typeof ws.root !== "string" || !ws.root) {
        errors.push(`workspaces[${index}].root must be a non-empty string`);
      }
      if (typeof ws.src !== "string" || !ws.src) {
        errors.push(`workspaces[${index}].src must be a non-empty string`);
      }
    }
  }

  if (!config.outputs || typeof config.outputs !== "object") {
    errors.push("`outputs` must be an object with graph and index paths");
  } else {
    const outputs = /** @type {Record<string, unknown>} */ (config.outputs);
    if (typeof outputs.graph !== "string" || !outputs.graph) {
      errors.push("`outputs.graph` must be a non-empty string");
    }
    if (typeof outputs.index !== "string" || !outputs.index) {
      errors.push("`outputs.index` must be a non-empty string");
    }
  }

  const slice = config.slice;
  if (slice && typeof slice === "object" && !Array.isArray(slice)) {
    const sliceObj = /** @type {Record<string, unknown>} */ (slice);
    const preset = sliceObj.preset;
    if (preset && preset !== "fsd-monorepo" && preset !== "fsd-solo") {
      errors.push(`\`slice.preset\` must be "fsd-monorepo" or "fsd-solo", got "${preset}"`);
    }
    if (preset === "fsd-monorepo" || !preset) {
      const imports = config.imports;
      const prefixes =
        imports && typeof imports === "object" && !Array.isArray(imports)
          ? /** @type {Record<string, unknown>} */ (imports).workspacePrefixes
          : undefined;
      if (!Array.isArray(prefixes) || prefixes.length === 0) {
        warnings.push(
          "`imports.workspacePrefixes` is empty with fsd-monorepo preset — cross-package slice deps may be incomplete",
        );
      }
    }
    if (preset === "fsd-solo") {
      const workspaces = config.workspaces;
      if (
        Array.isArray(workspaces) &&
        workspaces.length === 1 &&
        workspaces[0]?.root === "apps" &&
        workspaces[0]?.src === "src"
      ) {
        warnings.push(
          "fsd-solo preset detected but workspaces still uses the default monorepo layout. " +
            'Consider: workspaces: [{ root: "src", src: "." }]',
        );
      }
    }
  }

  return { errors, warnings };
}

/**
 * @param {TValidationResult} result
 */
export function formatValidationMessages(result) {
  const lines = [];
  for (const warning of result.warnings) {
    lines.push(`Warning: ${warning}`);
  }
  for (const error of result.errors) {
    lines.push(`Error: ${error}`);
  }
  return lines.join("\n");
}
