import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const { validateFindings } = createRequire(import.meta.url)("./upstream-6f636d23/validate-findings.cjs");
const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

test("embedded asymmetric JWKs are key material at their literal sites, without key bytes", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/jwk-literals", { output: "full" });
  for (const errors of Object.values(output.coverage.failures)) assert.deepEqual(errors, []);
  type Finding = { file: string; line: number; api: string; operation: string; fingerprint: string; asset: Record<string, unknown>; how: { what: string }[] };
  const all = output.report.findings as Finding[];
  const findings = all.filter((finding) => finding.api === "JWK literal");
  assert.deepEqual(findings.map(({ file, line, asset }) => [file, line, asset.family, asset.algorithm, asset.parameters, asset.key_bits]).sort(), [
    ["config.ts", 4, "RSA", "RSASSA-PSS with SHA-256", null, 24],
    ["config.ts", 5, "ECDSA", "ECDSA P-256", "P-256", 256],
    ["config.ts", 6, "ECDH", "ECDH P-521", "P-521", 521],
    ["config.ts", 7, "EdDSA", "Ed25519", "Ed25519", 256],
    ["config.ts", 8, "X448", "X448", "X448", 448],
    ["import.js", 2, "RSA", "RSA", null, 9],
    ["standalone.js", 1, "RSA", "RSA", null, 9],
  ]);
  for (const finding of findings) {
    assert.equal(finding.operation, "key-import");
    assert.match(finding.how[0]!.what, /key material in code, not an observed import call/);
  }
  const sameLine = all.filter((finding) => finding.file === "import.js" && finding.line === 2 && finding.operation === "key-import");
  assert.deepEqual(sameLine.map((finding) => finding.api).sort(), ["JWK literal", "node:crypto.createPublicKey"]);
  assert.equal(new Set(sameLine.map((finding) => finding.fingerprint)).size, 2);
  assert.deepEqual(validateFindings(output.formats.findings, "findings", { checkRelated: true }), []);
  assert.doesNotMatch(JSON.stringify(output), /AIAAAQ|AQAB|(?:PUBLIC|PRIVATE)_\w+_SENTINEL/);
});

test("full JS/TS test scanning includes code literals in runtime and type tests, but not JSON fixtures", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/jwk-literals", { output: "full", includeJsTests: "true" });
  type Finding = { file: string; asset: { algorithm: string }; reach: { status: string } };
  const findings = (output.report.findings as Finding[]).filter((row) => /^(test|type-tests|types)\//.test(row.file));
  assert.deepEqual(findings.map((row) => [row.file, row.asset.algorithm, row.reach.status]).sort(), [
    ["test/material.test.js", "Ed448", "test-only"],
    ["type-tests/material.ts", "X25519", "test-only"],
    ["types/material-tests.ts", "ECDSA P-384", "test-only"],
    ["types/material.test-d.ts", "Ed25519", "test-only"],
  ]);
  assert.equal(output.report.summary.reach.testOnly, findings.length);
});
