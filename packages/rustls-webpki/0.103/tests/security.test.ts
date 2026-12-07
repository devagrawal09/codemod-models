import assert from "node:assert/strict";
import { test } from "node:test";
import { rustlsWebpki } from "../src/index.ts";
import { CLI, json, run } from "./harness.ts";

/** Families `crypto-inventory` `formats.ts` QUANTUM marks `post_quantum`. */
const POST_QUANTUM = /^(ML-KEM|ML-DSA|SLH-DSA|LMS-XMSS)$/;

/** First matching constant, the same rule as the Rust pass (`assetOf`). */
function named(text: string) {
  const rust = rustlsWebpki().security()[0]?.rust;
  assert.equal(rust?.kind, "pki");
  assert.ok(rust.constants);
  return rust.constants.find((constant) => new RegExp(constant.pattern).test(text)) ?? null;
}

test("SignatureVerificationAlgorithm constants in ring and aws_lc_rs name the algorithm", () => {
  const signature = (family: string, algorithm: string, parameters: string, keyBits: number | null) => ({ family, algorithm, parameters, keyBits, fn: "signature" as const });
  const cases: [string, ReturnType<typeof signature>][] = [
    ["aws_lc_rs::ML_DSA_44", signature("ML-DSA", "ML-DSA-44", "ML-DSA-44", null)],
    ["aws_lc_rs::ML_DSA_65", signature("ML-DSA", "ML-DSA-65", "ML-DSA-65", null)],
    ["aws_lc_rs::ML_DSA_87", signature("ML-DSA", "ML-DSA-87", "ML-DSA-87", null)],
    ["ring::ED25519", signature("EdDSA", "Ed25519", "Ed25519", 256)],
    ["aws_lc_rs::ED25519", signature("EdDSA", "Ed25519", "Ed25519", 256)],
    ["ring::ECDSA_P256_SHA256", signature("ECDSA", "ECDSA P-256 with SHA-256", "P-256", 256)],
    ["aws_lc_rs::ECDSA_P256_SHA256", signature("ECDSA", "ECDSA P-256 with SHA-256", "P-256", 256)],
    ["ring::ECDSA_P256_SHA384", signature("ECDSA", "ECDSA P-256 with SHA-384", "P-256", 256)],
    ["aws_lc_rs::ECDSA_P256_SHA384", signature("ECDSA", "ECDSA P-256 with SHA-384", "P-256", 256)],
    ["aws_lc_rs::ECDSA_P256_SHA512", signature("ECDSA", "ECDSA P-256 with SHA-512", "P-256", 256)],
    ["ring::ECDSA_P384_SHA256", signature("ECDSA", "ECDSA P-384 with SHA-256", "P-384", 384)],
    ["aws_lc_rs::ECDSA_P384_SHA256", signature("ECDSA", "ECDSA P-384 with SHA-256", "P-384", 384)],
    ["ring::ECDSA_P384_SHA384", signature("ECDSA", "ECDSA P-384 with SHA-384", "P-384", 384)],
    ["aws_lc_rs::ECDSA_P384_SHA384", signature("ECDSA", "ECDSA P-384 with SHA-384", "P-384", 384)],
    ["aws_lc_rs::ECDSA_P384_SHA512", signature("ECDSA", "ECDSA P-384 with SHA-512", "P-384", 384)],
    ["aws_lc_rs::ECDSA_P521_SHA256", signature("ECDSA", "ECDSA P-521 with SHA-256", "P-521", 521)],
    ["aws_lc_rs::ECDSA_P521_SHA384", signature("ECDSA", "ECDSA P-521 with SHA-384", "P-521", 521)],
    ["aws_lc_rs::ECDSA_P521_SHA512", signature("ECDSA", "ECDSA P-521 with SHA-512", "P-521", 521)],
    ["ring::RSA_PKCS1_2048_8192_SHA256", signature("RSA", "RSA PKCS1 with SHA-256", "", null)],
    ["aws_lc_rs::RSA_PKCS1_2048_8192_SHA256_ABSENT_PARAMS", signature("RSA", "RSA PKCS1 with SHA-256", "", null)],
    ["ring::RSA_PKCS1_2048_8192_SHA384", signature("RSA", "RSA PKCS1 with SHA-384", "", null)],
    ["aws_lc_rs::RSA_PKCS1_2048_8192_SHA384_ABSENT_PARAMS", signature("RSA", "RSA PKCS1 with SHA-384", "", null)],
    ["ring::RSA_PKCS1_2048_8192_SHA512", signature("RSA", "RSA PKCS1 with SHA-512", "", null)],
    ["aws_lc_rs::RSA_PKCS1_2048_8192_SHA512_ABSENT_PARAMS", signature("RSA", "RSA PKCS1 with SHA-512", "", null)],
    ["ring::RSA_PKCS1_3072_8192_SHA384", signature("RSA", "RSA PKCS1 with SHA-384", "", null)],
    ["aws_lc_rs::RSA_PKCS1_3072_8192_SHA384", signature("RSA", "RSA PKCS1 with SHA-384", "", null)],
    ["ring::RSA_PSS_2048_8192_SHA256_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-256", "", null)],
    ["aws_lc_rs::RSA_PSS_2048_8192_SHA256_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-256", "", null)],
    ["ring::RSA_PSS_2048_8192_SHA384_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-384", "", null)],
    ["aws_lc_rs::RSA_PSS_2048_8192_SHA384_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-384", "", null)],
    ["ring::RSA_PSS_2048_8192_SHA512_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-512", "", null)],
    ["aws_lc_rs::RSA_PSS_2048_8192_SHA512_LEGACY_KEY", signature("RSA", "RSA PSS with SHA-512", "", null)],
  ];
  for (const [text, want] of cases) {
    const hit = named(text);
    assert.ok(hit, text);
    assert.equal(hit.asset.family, want.family, text);
    assert.equal(hit.asset.algorithm, want.algorithm, text);
    assert.equal(hit.asset.function, want.fn, text);
    assert.equal(hit.asset.key_bits, want.keyBits, text);
    if (want.parameters) assert.equal(hit.asset.parameters, want.parameters, text);
    if (want.family === "ML-DSA") assert.match(want.family, POST_QUANTUM, text);
    if (want.family === "RSA") assert.ok(hit.note?.includes("the key decides"), text);
  }
  assert.equal(named("EndEntityCert::try_from"), null);
  assert.equal(named("aws_lc_rs::ECDSA_P384_SHA3_384"), null);
});

test("every documented call shape in the fixture is what the crate's facts say it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
