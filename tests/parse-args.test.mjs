import test from "node:test";
import assert from "node:assert/strict";
import { parseCliArgs } from "../src/cli/parse-args.mjs";

test("parseCliArgs: accepts global flags after the command", () => {
  const result = parseCliArgs(["init", "--preset", "fsd-solo", "--cwd", "/tmp/project"]);
  assert.equal(result.command, "init");
  assert.deepEqual(result.commandArgs, ["--preset", "fsd-solo"]);
  assert.equal(result.cwd, "/tmp/project");
});

test("parseCliArgs: accepts global flags before the command", () => {
  const result = parseCliArgs(["--config", "/x/my.json", "query", "symbol", "cn"]);
  assert.equal(result.command, "query");
  assert.equal(result.configPath, "/x/my.json");
  assert.deepEqual(result.commandArgs, ["symbol", "cn"]);
});

test("parseCliArgs: keeps query filters in commandArgs (not stripped as globals)", () => {
  const result = parseCliArgs([
    "query",
    "impact",
    "Button",
    "--file",
    "packages/shared/src/ui/button.tsx",
    "--app",
    "platform",
  ]);
  assert.equal(result.command, "query");
  assert.deepEqual(result.commandArgs, [
    "impact",
    "Button",
    "--file",
    "packages/shared/src/ui/button.tsx",
    "--app",
    "platform",
  ]);
});

test("parseCliArgs: --help and --version in any position", () => {
  assert.equal(parseCliArgs(["--help"]).help, true);
  assert.equal(parseCliArgs(["query", "-h"]).help, true);
  assert.equal(parseCliArgs(["-v", "graph"]).version, true);
});

test("parseCliArgs: throws when --config/--cwd lack a value", () => {
  assert.throws(() => parseCliArgs(["--config"]), /requires a value/);
  assert.throws(() => parseCliArgs(["init", "--cwd"]), /requires a value/);
  assert.throws(() => parseCliArgs(["--cwd", "--help"]), /requires a value/);
});
