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

test("Rust result-forwarding chains and projected trait operations retain their exact call sites", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-wrapper-chain", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(validateFindings(out.formats.findings, "findings", { checkRelated: true }), []);

  const callers = out.observations.rustUses.filter((use: any) => use.localCaller && use.file === "src/lib.rs");
  const at = (line: number) => callers.filter((use: any) => use.line === line);
  assert.equal(at(10).length, 1);
  assert.equal(at(10)[0].api, "relay");
  assert.equal(at(10)[0].operation, "keygen");
  assert.deepEqual(at(10)[0].localCaller, {
    target: { file: "src/lib.rs", line: 4, column: 1 },
    via: [{ file: "src/lib.rs", line: 5, column: 15, api: "generate" }],
    sinks: [{ file: "src/operations.rs", line: 2, column: 5, api: "rcgen::KeyPair::generate" }],
  });
  assert.equal(at(18).length, 0); // The inner result was discarded.
  assert.equal(at(23).length, 0); // The same name resolves to the local non-crypto function.
  assert.equal(at(35).length, 1);
  assert.equal(at(35)[0].api, "refresh");
  assert.equal(at(35)[0].operation, "keygen");
  assert.deepEqual(at(35)[0].localCaller.via.map((hop: any) => [hop.line, hop.api]), [[31, "Rotation::rotate"]]);
  assert.equal(at(39).length, 1);
  assert.equal(at(39)[0].api, "public_key");
  assert.deepEqual(at(39)[0].localCaller.sinks, [
    { file: "src/operations.rs", line: 26, column: 52, api: "wasefire::crypto::ecdh::Private::public" },
  ]);
  assert.equal(at(43).length, 0); // Does not lift the call out of the deferred closure.
  assert.ok(callers.every((use: any) => use.family === "unknown" && use.algorithm === null && use.proposed === "needs_validation"));
});

test("Rust trait dispatch combines cross-file implementation evidence without matching lookalikes", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-trait-cross-file", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(validateFindings(out.formats.findings, "findings", { checkRelated: true }), []);
  const uses = out.observations.rustUses;
  const dispatches = uses.filter((use: any) => use.traitSinks);
  assert.equal(dispatches.length, 1);
  const [dispatch] = dispatches;
  assert.deepEqual([dispatch.file, dispatch.line, dispatch.operation, dispatch.family, dispatch.proposed], [
    "src/lib.rs", 10, "keygen", "unknown", "needs_validation",
  ]);
  assert.deepEqual(dispatch.traitSinks.map((sink: any) => `${sink.file}:${sink.line}:${sink.api}`).sort(), [
    "src/alternate.rs:8:p256::SecretKey::generate", "src/default.rs:7:rcgen::KeyPair::generate",
  ]);
  assert.ok(uses.some((use: any) => use.file === "src/lib.rs" && use.line === 14 && use.operation === "keygen" && use.localCaller?.via?.[0]?.line === 10));
  assert.ok(!uses.some((use: any) => use.file === "src/lib.rs" && [23, 27].includes(use.line)));
});

test("Rust trait dispatch does not choose between conflicting modeled operations across files", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-trait-cross-file", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(validateFindings(out.formats.findings, "findings", { checkRelated: true }), []);

  const uses = out.observations.rustUses;
  const sinks = uses.filter((use: any) => use.inFunction === "prepare" && use.typeEvidence.crate);
  assert.deepEqual(sinks.map((use: any) => [use.file, use.operation]).sort(), [
    ["src/alternate.rs", "key-import"],
    ["src/default.rs", "keygen"],
  ]);
  // Both direct sinks remain modeled, but projection requires agreement on the operation.
  assert.ok(sinks.every((use: any) => !["rejected", "out_of_scope"].includes(use.proposed)));
  assert.ok(!uses.some((use: any) => use.file === "src/lib.rs" && use.inFunction === "prepare_key"));
  assert.ok(!out.report.findings.some((finding: any) => finding.file === "src/lib.rs" && finding.line === 35));
});
