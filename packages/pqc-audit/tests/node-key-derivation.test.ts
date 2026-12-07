import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Node public-key extraction requires a proven private KeyObject", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("../workflow.ts", "fixtures/node-key-derivation", { output: "full" });
  for (const errors of Object.values(output.coverage.failures)) assert.deepEqual(errors, []);
  const api = "node:crypto.createPublicKey";
  const findings = output.report.findings as { file: string; line: number; api: string; operation: string; asset: { family: string } }[];
  assert.deepEqual(findings.filter((finding) => finding.api === api).map(({ line, operation, asset }) => [line, operation, asset.family]).sort((a, b) => Number(a[0]) - Number(b[0])), [
    [7, "key-export", "unknown"],
    [8, "key-export", "unknown"],
    [9, "key-import", "unknown"],
    [11, "key-import", "unknown"],
    [14, "key-import", "unknown"],
    [16, "key-import", "unknown"],
  ]);
  assert.ok(!findings.some((finding) => finding.line === 17));
  const uses = output.observations.uses as { line: number; api: string; algorithmSource: { keyOrigin?: { file: string; line: number; api: string }; how: string } }[];
  const extraction = uses.find((use) => use.api === api && use.line === 7);
  assert.deepEqual(extraction?.algorithmSource.keyOrigin, { file: "keys.js", line: 5, api: "node:crypto.createPrivateKey" });
  assert.match(extraction?.algorithmSource.how ?? "", /derives the public key/);
});
