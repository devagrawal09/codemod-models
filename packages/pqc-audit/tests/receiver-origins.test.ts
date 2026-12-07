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
  const calls = uses.filter((use) => /::(?:encode|decode|decode_header|VaultClientSettingsBuilder::default)$/.test(use.api));
  assert.deepEqual(calls.map((use) => [use.line, use.api, use.operation, use.family, use.proposed]), [
    [5, "jsonwebtoken::encode", "jwt-sign", "RSA", "needs_validation"],
    [6, "jsonwebtoken::decode", "jwt-verify", "RSA", "needs_validation"],
    [7, "jsonwebtoken::encode", "jwt-sign", "HMAC", "out_of_scope"],
    [8, "jsonwebtoken::decode_header", "other", "unknown", "needs_validation"],
    [9, "vaultrs::client::VaultClientSettingsBuilder::default", "tls-config", "unknown", "needs_validation"],
  ]);
  assert.ok(!uses.some((use) => use.line >= 17));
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
    [37, "p256::ecdsa::SigningKey::to_bytes", "key-export"],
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

test("typed fields, returned members and bounded parameters resolve without guessing from nested types", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/receiver-members", { output: "full", rust: "[]" });
  assert.deepEqual(out.coverage.failures.typescript, []);
  assert.deepEqual(out.observations.uses.map((use: any) => [use.line, use.api, use.operation]).sort((a: any, b: any) => a[0] - b[0]), [
    [15, "node:crypto.X509Certificate().verify", "cert-verify"],
    [23, "node:crypto.X509Certificate().verify", "cert-verify"],
    [29, "node:crypto.X509Certificate().verify", "cert-verify"],
    [35, "node:crypto.X509Certificate().verify", "cert-verify"],
    [40, "node:crypto.createSign().sign", "sign"],
    [41, "node:crypto.createVerify().verify", "verify"],
    [54, "node-rsa.default().encrypt", "encrypt"],
    [58, "node:crypto.X509Certificate().verify", "cert-verify"],
  ]);
  assert.deepEqual(out.observations.lookalikes.map((lookalike: any) => lookalike.line).sort(), [45, 47, 58]);
});

test("Rust ECDH export follows a typed field through its modeled trait implementation", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/receiver-members", { output: "full", ts: "[]" });
  assert.deepEqual(out.coverage.failures.rust, []);
  const uses = out.observations.rustUses.filter((use: any) => use.operation === "key-export");
  assert.deepEqual(uses.map((use: any) => [use.line, use.api, use.family]).sort((a: any, b: any) => a[0] - b[0]), [
    [13, "wasefire::crypto::ecdh::Private::public", "ECDH"],
    [27, "PublicKey::public_key", "unknown"],
    [37, "wasefire::crypto::ecdh::Public::export", "ECDH"],
  ]);
  assert.equal(uses.find((use: any) => use.line === 27).traitSinks[0].line, 13);
});

test("resolved Rust trait dispatch can report a possible operation, not the implementing algorithm", { skip }, () => {
  const out = run("../workflow.ts", "fixtures/rust-dispatch", { output: "full" }, {
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  const dispatched = out.observations.rustUses.filter((use: any) => use.traitSinks).sort((a: any, b: any) => a.line - b.line);
  assert.deepEqual(dispatched.map((use: any) => [use.line, use.api, use.operation, use.family, use.algorithm, use.proposed]), [
    ...[21, 26, 30].map((line) => [line, "Signing::sign", "sign", "unknown", null, "needs_validation"]),
    // The no-op candidate doesn't rule out signing in another reachable implementation.
    [49, "MaybeSigning::sign", "sign", "unknown", null, "needs_validation"],
  ]);
  assert.deepEqual(dispatched.map((use: any) => use.traitSinks.map((sink: any) => sink.line)), [[13], [13], [13], [41]]);
  // The concrete qualified call gets the stronger exact edge, not a second dispatch finding.
  const concrete = out.observations.rustUses.filter((use: any) => use.line === 34);
  assert.equal(concrete.length, 1);
  assert.equal(concrete[0].localCaller.sinks[0].line, 13);
  assert.equal(concrete[0].operation, "sign");
  assert.equal(concrete[0].family, "unknown");
  assert.ok(out.report.findings.some((finding: any) => finding.line === 21 && finding.how.some((item: any) => item.line === 13)));
  assert.deepEqual(out.observations.lookalikes.filter((item: any) => item.name === "sign"), []);
});
