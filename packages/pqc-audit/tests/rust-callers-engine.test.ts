import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";
const { validateFindings } = createRequire(import.meta.url)("./upstream-6f636d23/validate-findings.cjs");

test("one exact Rust hop links operations to aliases and method tokens, not lookalikes or deferred bodies", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-local-callers", { output: "full" }, {
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(validateFindings(out.formats.findings, "findings", { checkRelated: true }), []);

  const uses = out.observations.rustUses;
  const callers = uses.filter((use: any) => use.localCaller);
  assert.deepEqual(callers.map((use: any) => `${use.file}:${use.line}:${use.column}:${use.api}:${use.operation}`).sort(), [
    "src/lib.rs:23:5:read_key:key-import",
    "src/lib.rs:24:5:build_tls:tls-config",
    "src/lib.rs:5:5:make:cert-parse",
    "src/lib.rs:5:5:make:keygen",
    "src/lib.rs:7:10:verify:verify",
  ]);
  const makeKey = callers.find((use: any) => use.operation === "keygen");
  assert.deepEqual(makeKey.localCaller.target, { file: "src/helpers.rs", line: 3, column: 1 });
  assert.ok(makeKey.localCaller.sinks.some((sink: any) => sink.line === 5 && sink.api === "rcgen::KeyPair::generate"));
  const verify = callers.find((use: any) => use.operation === "verify");
  assert.deepEqual(verify.localCaller.sinks, [{ file: "src/helpers.rs", line: 14, column: 14, api: "p384::ecdsa::VerifyingKey::verify" }]);
  assert.ok(uses.some((use: any) => use.file === "src/helpers.rs" && use.line === 14 && use.typeEvidence.crate === "p384"));
  assert.ok(callers.every((use: any) => use.family === "unknown" && use.algorithm === null && use.key_bits === null && use.proposed === "needs_validation"));
  const finding = out.report.findings.find((item: any) => item.file === "src/lib.rs" && item.line === 7);
  assert.equal(finding.reach.status, "entry-point");
  assert.equal(finding.reach.function, "outer");
  assert.ok(finding.how.some((e: any) => e.file === "src/helpers.rs" && e.line === 14 && /VerifyingKey::verify/.test(e.what)));
});
