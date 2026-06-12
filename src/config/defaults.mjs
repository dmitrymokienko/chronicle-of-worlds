/** @typedef {{ root: string, src: string }} TWorkspace */
/** @typedef {{ preset?: string, apps?: string[] }} TSliceConfig */
/** @typedef {{ workspacePrefixes?: string[], aliasPrefixes?: string[] }} TImportsConfig */
/** @typedef {{ serverFnCallee?: string, routeCallee?: string }} TFrameworkConfig */
/** @typedef {{ graph: string, index: string }} TOutputsConfig */
/** @typedef {{ artifactRoots?: string[] }} TQueryConfig */

/** @typedef {{
 *   workspaces: TWorkspace[],
 *   exclude?: string[],
 *   slice: TSliceConfig,
 *   imports: TImportsConfig,
 *   framework: TFrameworkConfig,
 *   outputs: TOutputsConfig,
 *   query: TQueryConfig,
 * }} TChronicleConfig */

/** @returns {TChronicleConfig} */
export function getDefaultConfig() {
  return {
    workspaces: [
      { root: "apps", src: "src" },
      { root: "packages", src: "src" },
    ],
    exclude: [],
    slice: {
      preset: "fsd-monorepo",
      apps: [],
    },
    imports: {
      workspacePrefixes: [],
      aliasPrefixes: ["~/"],
    },
    framework: {
      serverFnCallee: "createServerFn",
      routeCallee: "createFileRoute",
    },
    outputs: {
      graph: ".chronicle/graph.json",
      index: ".chronicle/index.json",
    },
    query: {
      artifactRoots: [".chronicle"],
    },
  };
}
