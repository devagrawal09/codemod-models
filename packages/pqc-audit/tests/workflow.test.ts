import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const require = createRequire(import.meta.url);
const { validateFindings } = require("./upstream-6f636d23/validate-findings.cjs");
const { validateLedger } = require("./upstream-6f636d23/validate-coverage-ledger.cjs");
const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";
const row = (item: any) => `${item.file}:${item.line} ${item.api} ${item.proposed} ${item.family}/${item.algorithm}/${item.key_bits}`;

test("fixture cases: classified uses, lookalikes, markers, and libraries no model covers", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { name: "pqc-cases", unit: "repo/pqc-cases" });
  assert.equal(output.schema, "pqc-audit/2");
  assert.deepEqual(output.observations.uses.map(row), [
    "src/aliased-signer.js:8 jsonwebtoken.sign confirmable ECDSA/ECDSA P-256 with SHA-256/256",
    "src/config-alg.js:7 jsonwebtoken.sign needs_validation unknown/null/null",
    "src/config-alg.js:11 jsonwebtoken.sign needs_validation unknown/null/null",
    "src/not-crypto.js:9 local:sign rejected unknown/null/null",
    "src/release-signer.ts:9 node:crypto.sign confirmable EdDSA/Ed25519/256",
    "src/unguarded.ts:4 node:crypto.sign needs_validation unknown/null/null",
  ]);
  assert.deepEqual(output.observations.lookalikes.map((item: any) => `${item.file}:${item.line} ${item.name}`), ["rust/verify.rs:13 verify"]);
  assert.deepEqual(output.observations.markers.map((item: any) => `${item.file}:${item.line} ${item.value}`), ["src/aliased-signer.js:5 ES256", "src/settings.js:3 RS256"]);
  assert.deepEqual(output.coverage.models.used, ["jsonwebtoken", "node:crypto"]);
  assert.deepEqual(output.coverage.models.notModeled.map((entry: any) => entry.module), ["crate ed25519_dalek"]);
  assert.equal(output.coverage.files.accountedFor, output.coverage.files.listed);
});

test("findings and the coverage ledger pass the pinned upstream validators; the CBOM is CycloneDX 1.6", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { name: "pqc-cases", unit: "repo/pqc-cases", formats: "true" });
  const { findings, coverageLedger, cbom, report } = output.formats;
  assert.deepEqual(validateFindings(findings, "findings", { checkRelated: true }), []);
  assert.deepEqual(validateLedger(coverageLedger, findings, { requireAllAreas: true }), []);
  assert.deepEqual(findings.map((finding: any) => finding.verdict).sort(), ["needs_validation", "needs_validation", "needs_validation", "needs_validation", "needs_validation", "rejected"]);
  assert.equal(cbom.bomFormat, "CycloneDX");
  assert.equal(cbom.specVersion, "1.6");
  assert.deepEqual(cbom.components, []);
  assert.match(report, /^# Public-key inventory: pqc-cases/);
});

test("languages without a semantic pass are not covered, with candidate counts; secret and key files are never opened", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/not-covered", { name: "not-covered", unit: "repo/not-covered" });
  assert.deepEqual(output.coverage.notCovered.map((language: any) => language.language), ["Go", "Java", "Kotlin", "Python"]);
  assert.deepEqual(output.inventory.secretFilesNotOpened.map((item: any) => item.file), ["deploy/.env", "deploy/server.pem"]);
  assert.equal(output.coverage.files.accountedFor, output.coverage.files.listed);
  const text = JSON.stringify(output);
  assert.ok(!text.includes("PLACEHOLDER"), "no text of a secret file in the output");
  assert.ok(!text.includes("placeholder: a file named like a key"), "no text of a key file in the output");
});

test("Rust off: .rs files are reported as not covered with their candidate counts", { skip }, () => {
  const output = run("../workflow.ts", "fixtures/pqc-cases", { name: "pqc-cases", rust: "[]" });
  assert.deepEqual(output.coverage.languagesSkipped, ["rust"]);
  assert.deepEqual(output.coverage.notCovered.map((language: any) => language.language), ["Rust"]);
});

test("two runs give the same output", { skip }, () => {
  const a = run("../workflow.ts", "fixtures/pqc-cases", { name: "pqc-cases" });
  const b = run("../workflow.ts", "fixtures/pqc-cases", { name: "pqc-cases" });
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});
