import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { ECDSA_CURVES, RSA_SIG_NAMES } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (paramiko 5.1.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("each Api has one fact", () => {
  const apis = facts!.crypto!.map((op) => op.api);
  assert.deepEqual(apis.filter((api, i) => apis.indexOf(api) !== i), []);
});

test("RSAKey.generate has no default size; ECDSAKey.generate defaults to P-256", () => {
  assert.deepEqual(ops("RSAKey.generate").keySize, { arg: 0, option: "bits" });
  const rules = ops("ECDSAKey.generate").algorithm!;
  const fallback = rules.at(-1)!;
  assert.ok("absent" in fallback);
  assert.equal(fallback.default, ECDSA_CURVES["SECP256R1"]);
});

test("an RSA key signs rsa-sha2-512 unless told otherwise", () => {
  const rules = ops("RSAKey.from_private_key_file().sign_ssh_data").algorithm!;
  assert.deepEqual(rules[0], { from: { arg: 1, option: "algorithm" }, names: RSA_SIG_NAMES });
  assert.ok("absent" in rules[1]! && rules[1].default === RSA_SIG_NAMES["rsa-sha2-512"]);
  assert.equal(RSA_SIG_NAMES["ssh-rsa"], undefined);
});

test("Ed25519 keys are fixed; loaded keys of unknown type read the file", () => {
  assert.equal(ops("Ed25519Key.from_private_key_file").operation, "key-import");
  assert.deepEqual(ops("Ed25519Key.from_private_key_file().sign_ssh_data").algorithm, [{ fixed: { family: "EdDSA", algorithm: "Ed25519", parameters: "Ed25519", key_bits: 256, function: "signature" } }]);
  assert.equal(ops("Ed25519Key.from_private_key_file().write_private_key_file").operation, "key-export");
  assert.equal(ops("RSAKey().public_numbers").operation, "key-export");
  assert.equal(ops("Agent().get_keys").operation, "key-import");
  assert.equal(ops("AgentKey().sign_ssh_data").operation, "sign");
  assert.deepEqual(ops("PKey.from_path").algorithm, [{ fromKey: true }]);
});

test("SSH connections are negotiated key agreements", () => {
  const op = ops("SSHClient().connect");
  assert.equal(op.operation, "key-agreement");
  assert.equal(op.algorithm, undefined);
  assert.match(op.note!, /mlkem768x25519-sha256/);
});
