import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("candidate locations are file and line, with the upstream pattern ids", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/repo");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.secret, [true, true, false]);
  assert.deepEqual(output.lines, [
    "package.json:4 crypto-library npm/jose",
    "package.json:4 token-signing",
    "scripts/release.sh:2 certificates",
    "scripts/release.sh:2 crypto-api",
    "src/keys.ts:1 crypto-api",
    "src/keys.ts:2 crypto-api",
    "src/keys.ts:2 rsa",
    "src/keys.ts:3 ecdsa",
  ]);
});
