import assert from "node:assert/strict";
import { test } from "node:test";
import { awsLcRs } from "../src/index.ts";
import { CLI, json, run } from "./harness.ts";

/** Families `crypto-inventory` `formats.ts` QUANTUM marks `post_quantum`. */
const POST_QUANTUM = /^(ML-KEM|ML-DSA|SLH-DSA|LMS-XMSS)$/;

/** First matching constant, the same rule as the Rust pass (`assetOf`). */
function named(text: string) {
  const constants = awsLcRs().security()[0]?.rust?.constants;
  assert.ok(constants);
  return constants.find((constant) => new RegExp(constant.pattern).test(text)) ?? null;
}

test("ML-DSA, ML-KEM and the SHA3 ECDSA constants that exist at 1.19.0 name the algorithm", () => {
  const cases: [string, string, string, string, number | null, "signature" | "key_exchange"][] = [
    ["signature::ML_DSA_44", "ML-DSA", "ML-DSA-44", "ML-DSA-44", null, "signature"],
    ["signature::ML_DSA_44_SIGNING", "ML-DSA", "ML-DSA-44", "ML-DSA-44", null, "signature"],
    ["unstable::signature::MLDSA_44", "ML-DSA", "ML-DSA-44", "ML-DSA-44", null, "signature"],
    ["unstable::signature::MLDSA_44_SIGNING", "ML-DSA", "ML-DSA-44", "ML-DSA-44", null, "signature"],
    ["signature::ML_DSA_65", "ML-DSA", "ML-DSA-65", "ML-DSA-65", null, "signature"],
    ["signature::ML_DSA_65_SIGNING", "ML-DSA", "ML-DSA-65", "ML-DSA-65", null, "signature"],
    ["unstable::signature::MLDSA_65", "ML-DSA", "ML-DSA-65", "ML-DSA-65", null, "signature"],
    ["unstable::signature::MLDSA_65_SIGNING", "ML-DSA", "ML-DSA-65", "ML-DSA-65", null, "signature"],
    ["signature::ML_DSA_87", "ML-DSA", "ML-DSA-87", "ML-DSA-87", null, "signature"],
    ["signature::ML_DSA_87_SIGNING", "ML-DSA", "ML-DSA-87", "ML-DSA-87", null, "signature"],
    ["unstable::signature::MLDSA_87", "ML-DSA", "ML-DSA-87", "ML-DSA-87", null, "signature"],
    ["unstable::signature::MLDSA_87_SIGNING", "ML-DSA", "ML-DSA-87", "ML-DSA-87", null, "signature"],
    ["ECDSA_P384_SHA3_384_FIXED", "ECDSA", "ECDSA P-384 with SHA3-384", "P-384", 384, "signature"],
    ["ECDSA_P384_SHA3_384_ASN1", "ECDSA", "ECDSA P-384 with SHA3-384", "P-384", 384, "signature"],
    ["ECDSA_P384_SHA3_384_FIXED_SIGNING", "ECDSA", "ECDSA P-384 with SHA3-384", "P-384", 384, "signature"],
    ["ECDSA_P384_SHA3_384_ASN1_SIGNING", "ECDSA", "ECDSA P-384 with SHA3-384", "P-384", 384, "signature"],
    ["ECDSA_P521_SHA3_512_FIXED", "ECDSA", "ECDSA P-521 with SHA3-512", "P-521", 521, "signature"],
    ["ECDSA_P521_SHA3_512_ASN1", "ECDSA", "ECDSA P-521 with SHA3-512", "P-521", 521, "signature"],
    ["ECDSA_P521_SHA3_512_FIXED_SIGNING", "ECDSA", "ECDSA P-521 with SHA3-512", "P-521", 521, "signature"],
    ["ECDSA_P521_SHA3_512_ASN1_SIGNING", "ECDSA", "ECDSA P-521 with SHA3-512", "P-521", 521, "signature"],
    ["ECDSA_P256K1_SHA3_256_FIXED", "ECDSA", "ECDSA secp256k1 with SHA3-256", "secp256k1", 256, "signature"],
    ["ECDSA_P256K1_SHA3_256_ASN1", "ECDSA", "ECDSA secp256k1 with SHA3-256", "secp256k1", 256, "signature"],
    ["ECDSA_P256K1_SHA3_256_FIXED_SIGNING", "ECDSA", "ECDSA secp256k1 with SHA3-256", "secp256k1", 256, "signature"],
    ["ECDSA_P256K1_SHA3_256_ASN1_SIGNING", "ECDSA", "ECDSA secp256k1 with SHA3-256", "secp256k1", 256, "signature"],
    ["kem::ML_KEM_512", "ML-KEM", "ML-KEM-512", "ML-KEM-512", null, "key_exchange"],
    ["kem::ML_KEM_768", "ML-KEM", "ML-KEM-768", "ML-KEM-768", null, "key_exchange"],
    ["kem::ML_KEM_1024", "ML-KEM", "ML-KEM-1024", "ML-KEM-1024", null, "key_exchange"],
    ["ECDSA_P384_SHA384_ASN1", "ECDSA", "ECDSA P-384 with SHA-384", "P-384", 384, "signature"],
    ["ECDSA_P521_SHA512_FIXED", "ECDSA", "ECDSA P-521 with SHA-512", "P-521", 521, "signature"],
    ["ECDSA_P256K1_SHA256_ASN1", "ECDSA", "ECDSA secp256k1 with SHA-256", "secp256k1", 256, "signature"],
  ];
  for (const [text, family, algorithm, parameters, keyBits, fn] of cases) {
    const hit = named(text);
    assert.ok(hit, text);
    assert.equal(hit.asset.family, family, text);
    assert.equal(hit.asset.algorithm, algorithm, text);
    assert.equal(hit.asset.parameters, parameters, text);
    assert.equal(hit.asset.key_bits, keyBits, text);
    assert.equal(hit.asset.function, fn, text);
    if (family === "ML-DSA" || family === "ML-KEM") assert.match(family, POST_QUANTUM, text);
  }
  assert.equal(named("ECDSA_P256_SHA3_256_ASN1"), null);
  assert.equal(named("ECDSA_P256_SHA3_256_FIXED_SIGNING"), null);
});

test("every documented call shape in the fixture is what the crate's facts say it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
