import assert from "node:assert/strict";
import { test } from "node:test";
import { wasefire } from "../src/index.ts";

const facts = wasefire().security();
const rust = facts[0]!.rust!;
const notPublicKey = new RegExp(rust.notPublicKey!);

/** What the Rust pass would pick: first constant whose pattern matches `path + statement`. */
function assetOf(path: string, around = "") {
  const text = `${path} ${around}`;
  if (notPublicKey.test(path)) return "skip";
  for (const constant of rust.constants ?? []) if (new RegExp(constant.pattern).test(text)) return constant.asset;
  return null;
}

test("three crates, the names a use path writes", () => {
  assert.deepEqual(facts.map((fact) => fact.rust?.crate), ["wasefire", "wasefire_applet_api", "wasefire_board_api"]);
  assert.deepEqual(facts.map((fact) => fact.library.modeledFor), ["0.8.x", "0.9.x", "0.10.x"]);
});

test("curve named next to the call is confirmable; unnamed curve is absent", () => {
  const p256 = assetOf("wasefire::crypto::ecdsa::Private::generate", "let key: Private<P256> = Private::generate()");
  assert.equal(p256 && p256 !== "skip" && p256.algorithm, "ECDSA P-256 with SHA-256");
  assert.equal(p256 && p256 !== "skip" && p256.key_bits, 256);
  const bare = assetOf("wasefire::crypto::ecdsa::Private::generate", "Private::generate().unwrap()");
  assert.equal(bare && bare !== "skip" && bare.algorithm, "ECDSA");
  assert.equal(bare && bare !== "skip" && bare.key_bits, null);
  const p384 = assetOf("wasefire::crypto::ecdsa::Private::generate", "Private::<P384>::generate()");
  assert.equal(p384 && p384 !== "skip" && p384.key_bits, 384);
});

test("ed25519 is the module default; hash and cbc are not public-key", () => {
  const ed = assetOf("wasefire::crypto::ed25519::Private::generate");
  assert.equal(ed && ed !== "skip" && ed.family, "EdDSA");
  assert.equal(ed && ed !== "skip" && ed.algorithm, "Ed25519");
  assert.equal(assetOf("wasefire::crypto::hash::sha256"), "skip");
  assert.equal(assetOf("wasefire::crypto::cbc::encrypt"), "skip");
  assert.equal(assetOf("wasefire::rng::fill"), "skip");
  assert.equal(assetOf("wasefire_board_api::crypto::Sha256::update"), "skip");
  assert.notEqual(assetOf("wasefire::crypto::ecdsa::Private::generate"), "skip");
});

test("board aliases and applet Curve variants", () => {
  const board = assetOf("wasefire_board_api::crypto::P256Ecdsa::generate");
  assert.equal(board && board !== "skip" && board.parameters, "P-256");
  assert.equal(board && board !== "skip" && board.family, "ECDSA");
  const applet = assetOf("wasefire_applet_api::crypto::ecdsa::generate", "applet_ecdsa::Curve::P384");
  assert.equal(applet && applet !== "skip" && applet.parameters, "P-384");
  const dh = assetOf("wasefire_board_api::crypto::P384Ecdh::shared");
  assert.equal(dh && dh !== "skip" && dh.family, "ECDH");
  assert.equal(dh && dh !== "skip" && dh.key_bits, 384);
});

test("ECDH public and shared extraction do not create a second agreement", () => {
  const byApi = new Map(facts[0]?.crypto?.map((fact) => [fact.api, fact.operation]));
  assert.equal(byApi.get("crypto::ecdh::Shared::new"), "key-agreement");
  assert.equal(byApi.get("crypto::ecdh::Shared().export"), "key-export");
  assert.equal(byApi.get("crypto::ecdh::Private().public"), "key-export");
  assert.equal(byApi.get("crypto::ecdh::Public().export"), "key-export");
});

test("every public-key asset is a quantum-vulnerable family, and notes name the default", () => {
  const pq = /^(ML-KEM|ML-DSA|SLH-DSA|FN-DSA|LMS-XMSS|NTRU-Prime)$/;
  for (const constant of rust.constants ?? []) {
    assert.equal(pq.test(constant.asset.family), false, constant.pattern);
    assert.match(constant.note ?? "", /default: absent|algorithm default: Ed25519/);
  }
  const ed = rust.constants?.find((constant) => constant.asset.algorithm === "Ed25519");
  assert.match(ed?.note ?? "", /algorithm default: Ed25519/);
  const bare = rust.constants?.find((constant) => constant.asset.algorithm === "ECDSA" && constant.asset.key_bits === null);
  assert.match(bare?.note ?? "", /curve default: absent/);
});
