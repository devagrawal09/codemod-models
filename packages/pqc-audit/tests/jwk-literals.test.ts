import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const { validateFindings } = createRequire(import.meta.url)("./upstream-6f636d23/validate-findings.cjs");
const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

test("embedded asymmetric JWKs are key material at their literal sites, without key bytes", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/jwk-literals", { output: "full" });
  for (const errors of Object.values(output.coverage.failures)) assert.deepEqual(errors, []);
  const findings = output.report.findings as { file: string; line: number; api: string; operation: string; asset: Record<string, unknown>; how: { what: string }[] }[];
  assert.deepEqual(findings.map(({ file, line, asset }) => [file, line, asset.family, asset.algorithm, asset.parameters, asset.key_bits]).sort(), [
    ["config.ts", 4, "RSA", "RSASSA-PSS with SHA-256", null, 24],
    ["config.ts", 5, "ECDSA", "ECDSA P-256", "P-256", 256],
    ["config.ts", 6, "ECDH", "ECDH P-521", "P-521", 521],
    ["config.ts", 7, "EdDSA", "Ed25519", "Ed25519", 256],
    ["config.ts", 8, "X448", "X448", "X448", 448],
    ["standalone.js", 1, "RSA", "RSA", null, 9],
  ]);
  for (const finding of findings) {
    assert.equal(finding.api, "JWK literal");
    assert.equal(finding.operation, "key-import");
    assert.match(finding.how[0]!.what, /key material in code, not an observed import call/);
  }
  assert.deepEqual(validateFindings(output.formats.findings, "findings", { checkRelated: true }), []);
  assert.doesNotMatch(JSON.stringify(output), /AIAAAQ|AQAB|(?:PUBLIC|PRIVATE)_\w+_SENTINEL/);
});

test("full JS test scanning includes code literals, but not JSON fixture objects", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/jwk-literals", { output: "full", includeJsTests: "true" });
  const findings = output.report.findings.filter((row: { file: string }) => row.file.startsWith("test/"));
  assert.deepEqual(findings.map((row: { file: string; asset: { algorithm: string } }) => [row.file, row.asset.algorithm]), [
    ["test/material.test.js", "Ed448"],
  ]);
});
