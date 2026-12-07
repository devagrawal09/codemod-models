import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

const skip = CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI";

test("resolved Rust path facts override verb heuristics without matching lookalike calls", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-path-facts", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const uses = out.observations.rustUses as any[];
  const calls = uses.filter((use) => /::(?:encode|decode|VaultClientSettingsBuilder::default)$/.test(use.api));
  assert.deepEqual(calls.map((use) => [use.line, use.api, use.operation, use.family, use.proposed]), [
    [5, "jsonwebtoken::encode", "jwt-sign", "RSA", "needs_validation"],
    [6, "jsonwebtoken::decode", "jwt-verify", "RSA", "needs_validation"],
    [7, "jsonwebtoken::encode", "jwt-sign", "HMAC", "out_of_scope"],
    [9, "vaultrs::client::VaultClientSettingsBuilder::default", "tls-config", "unknown", "needs_validation"],
  ]);
  assert.ok(!uses.some((use) => use.line >= 17 || use.api.endsWith("::decode_header")));
});

test("Rust receiver identity follows aliases, fallible values and builder returns, not nearby crypto calls", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/receiver-origins", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(out.observations.rustUses.filter((use: any) => use.method).map((use: any) => [use.line, use.api, use.operation]), [
    [15, "p256::ecdsa::SigningKey::sign", "sign"],
    [18, "p256::ecdsa::SigningKey::sign", "sign"],
    [20, "p256::ecdsa::SigningKey::sign", "sign"],
    [25, "p256::ecdsa::SigningKey::sign", "sign"],
    [32, "vaultrs::client::VaultClientSettingsBuilder::verify", "tls-config"],
    [34, "vaultrs::client::VaultClientSettingsBuilder::verify", "tls-config"],
    [46, "russh::keys::PublicKey::to_openssh", "key-export"],
    [55, "ring::signature::Ed25519KeyPair::sign", "sign"],
    [68, "rsa::RsaPublicKey::encrypt", "encrypt"],
  ]);
  const encrypt = out.observations.rustUses.find((use: any) => use.line === 68);
  assert.equal(encrypt.algorithm, "RSAES-PKCS1-v1_5");
  assert.deepEqual(out.observations.lookalikes.filter((item: any) => item.file === "rust.rs").map((item: any) => [item.line, item.name]), [[78, "encrypt"]]);
});

test("JS/TS and Python follow typed aliases and receiver results without treating local methods as crypto", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/receiver-origins", { output: "full", rust: "[]" });
  const uses = out.observations.uses.filter((use: any) => /\.(sign|verify)$/.test(use.api));
  assert.deepEqual(uses.map((use: any) => `${use.file}:${use.line} ${use.api}`).sort(), [
    "plain.js:8 node:crypto.X509Certificate().verify",
    "typed.py:16 cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey().sign",
    "typed.py:24 cryptography.hazmat.primitives.asymmetric.ed25519.Ed25519PrivateKey.generate().sign",
    "typed.ts:11 node:crypto.X509Certificate().verify",
    "typed.ts:18 node:crypto.X509Certificate().verify",
  ]);
  assert.ok(out.observations.uses.some((use: any) =>
    use.file === "typed.py" && use.line === 23 && use.operation === "keygen" &&
    use.resolution.via === "wrapper" && use.resolution.definedAt.line === 20));
  assert.deepEqual(out.observations.lookalikes, []);
});

test("resolved Rust trait dispatch can report a possible operation, not the implementing algorithm", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-dispatch", { output: "full" }, {
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  const dispatched = out.observations.rustUses.filter((use: any) => use.traitSinks).sort((a: any, b: any) => a.line - b.line);
  assert.deepEqual(dispatched.map((use: any) => [use.line, use.api, use.operation, use.family, use.algorithm, use.proposed]), [21, 26, 30].map((line) =>
    [line, "Signing::sign", "sign", "unknown", null, "needs_validation"]));
  assert.ok(dispatched.every((use: any) => use.traitSinks.length === 1 && use.traitSinks[0].line === 13));
  // The concrete qualified call gets the stronger exact edge, not a second dispatch finding.
  const concrete = out.observations.rustUses.filter((use: any) => use.line === 34);
  assert.equal(concrete.length, 1);
  assert.equal(concrete[0].localCaller.sinks[0].line, 13);
  assert.equal(concrete[0].operation, "sign");
  assert.equal(concrete[0].family, "unknown");
  assert.ok(out.report.findings.some((finding: any) => finding.line === 21 && finding.how.some((item: any) => item.line === 13)));
  assert.deepEqual(out.observations.lookalikes.filter((item: any) => item.name === "sign").map((item: any) => item.line), [49]);
});
