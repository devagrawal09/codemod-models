import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { EC_CURVES, HPKE_KEMS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);
const A = "hazmat.primitives.asymmetric";

test("modeled operations, declared types, results and inert names exist in cryptography 51.0.1", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("RSA, DSA and DH key generation have no default size: the size is the key_size argument", () => {
  assert.deepEqual(ops(`${A}.rsa.generate_private_key`).keySize, { arg: 1, option: "key_size" });
  assert.deepEqual(ops(`${A}.dsa.generate_private_key`).keySize, { arg: 0, option: "key_size" });
  assert.deepEqual(ops(`${A}.dh.generate_parameters`).keySize, { arg: 1, option: "key_size" });
  for (const api of [`${A}.rsa.generate_private_key`, `${A}.dsa.generate_private_key`, `${A}.dh.generate_parameters`]) {
    const rule = ops(api).algorithm![0]!;
    assert.ok("fixed" in rule && rule.fixed.key_bits === null, api);
  }
});

test("EC keys take the curve class at the curve parameter", () => {
  const rule = ops(`${A}.ec.generate_private_key`).algorithm![0]!;
  assert.ok("from" in rule);
  assert.deepEqual(rule.from, { arg: 0, option: "curve" });
  assert.equal(rule.names, EC_CURVES);
  assert.deepEqual(EC_CURVES["SECP256R1"], { family: "ECDSA", algorithm: "EC P-256", parameters: "P-256", key_bits: 256, function: "other" });
  assert.equal((EC_CURVES["SECP521R1"] as { key_bits: number }).key_bits, 521);
});

test("a method of a key made in code reads the maker; a typed key falls back to the family", () => {
  const made = ops(`${A}.rsa.generate_private_key().sign`);
  assert.deepEqual(made.algorithm!.map((rule) => Object.keys(rule)[0]), ["fromMaker", "fixed"]);
  assert.deepEqual(made.payload, { arg: 0, option: "data" });
  assert.equal(ops(`${A}.rsa.RSAPrivateKey().public_key().verify`).operation, "verify");
  assert.equal(ops(`${A}.rsa.generate_private_key().public_key().encrypt`).operation, "encrypt");
  assert.deepEqual(facts!.types![`${A}.rsa.RSAPrivateKey()`], ["RSAPrivateKey"]);
  const exchange = ops(`${A}.ec.generate_private_key().exchange`);
  assert.equal(exchange.operation, "key-agreement");
  assert.deepEqual(exchange.key, { arg: 1, option: "peer_public_key" });
});

test("Ed25519, X25519 and the post-quantum key classes fix the algorithm", () => {
  const fixed = (api: string) => {
    const rule = ops(api).algorithm![0]!;
    assert.ok("fixed" in rule, api);
    return rule.fixed;
  };
  assert.equal(fixed(`${A}.ed25519.Ed25519PrivateKey.generate().sign`).algorithm, "Ed25519");
  assert.equal(fixed(`${A}.x25519.X25519PrivateKey.generate().exchange`).family, "X25519");
  assert.equal(fixed(`${A}.mlkem.MLKEM768PrivateKey.generate`).family, "ML-KEM");
  assert.equal(fixed(`${A}.mlkem.MLKEM1024PublicKey.from_public_bytes().encapsulate`).algorithm, "ML-KEM-1024");
  assert.equal(fixed(`${A}.mldsa.MLDSA65PrivateKey.generate().sign`).family, "ML-DSA");
  assert.equal(fixed(`${A}.mldsa.MLDSA87PublicKey.from_public_bytes().verify`).algorithm, "ML-DSA-87");
  assert.equal((HPKE_KEMS["MLKEM768_X25519"] as { family: string }).family, "ML-KEM");
});

test("numbers construction and the methods that read a key's components", () => {
  assert.equal(ops(`${A}.rsa.RSAPrivateNumbers`).operation, "key-import");
  assert.equal(ops(`${A}.rsa.RSAPrivateNumbers().private_key().sign`).operation, "sign");
  assert.equal(ops(`${A}.rsa.RSAPublicNumbers().public_key().encrypt`).operation, "encrypt");
  assert.equal(ops(`${A}.rsa.RSAPrivateKey().private_numbers`).operation, "key-export");
  assert.equal(ops(`${A}.ec.EllipticCurvePublicKey().public_numbers`).operation, "key-export");
  const curve = ops(`${A}.ec.EllipticCurvePublicNumbers`).algorithm![0]!;
  assert.ok("from" in curve);
  assert.deepEqual(curve.from, { arg: 2, option: "curve" });
  assert.equal(ops("hazmat.primitives.serialization.load_pem_private_key().private_numbers").operation, "key-export");
  assert.equal(ops("hazmat.primitives.serialization.load_pem_private_key().public_key").operation, "other");
  assert.equal(ops("x509.load_pem_x509_certificate().public_key").operation, "key-export");
  assert.equal(ops("x509.CertificateSigningRequest().public_key").operation, "key-export");
  assert.equal(ops("x509.load_pem_x509_certificate().public_bytes").operation, "cert-parse");
  assert.equal(ops("x509.Certificate().public_bytes").protocol, "X.509");
});

test("result facts describe the immediate receiver, including a round trip through key numbers", () => {
  const results = facts!.results!;
  assert.equal(results[`${A}.ec.EllipticCurvePrivateKey().public_key`], `${A}.ec.EllipticCurvePublicKey()`);
  assert.equal(results[`${A}.ec.EllipticCurvePublicKey().public_numbers`], `${A}.ec.EllipticCurvePublicNumbers()`);
  assert.equal(results[`${A}.ec.EllipticCurvePublicNumbers().public_key`], `${A}.ec.EllipticCurvePublicKey()`);
});

test("loaded keys and certificates: the key material decides", () => {
  for (const api of ["hazmat.primitives.serialization.load_pem_private_key", "hazmat.primitives.serialization.load_der_public_key", "hazmat.primitives.serialization.load_ssh_private_key", "x509.load_pem_x509_certificate().public_key"]) {
    assert.deepEqual(ops(api).algorithm, [{ fromKey: true }], api);
  }
  assert.equal(ops("hazmat.primitives.serialization.load_pem_private_key().sign").operation, "sign");
  assert.equal(ops("x509.load_pem_x509_certificate().public_key().verify").operation, "verify");
  const sign = ops("x509.CertificateBuilder().sign");
  assert.deepEqual(sign.key, { arg: 0, option: "private_key" });
  assert.equal(sign.protocol, "X.509");
});

test("symmetric, hash and KDF APIs are out of scope", () => {
  for (const api of ["fernet.Fernet", "hazmat.primitives.ciphers.aead.AESGCM", "hazmat.primitives.kdf.hkdf.HKDF", "hazmat.primitives.hmac.HMAC"]) assert.equal(ops(api).scope, "symmetric", api);
});
