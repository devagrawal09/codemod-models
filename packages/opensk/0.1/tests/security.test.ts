import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";
import model from "../src/index.ts";

const PRIVATE = "api::private_key::PrivateKey";
const COSE = "ctap::data_formats::CoseKey";

test("OpenSK facts don't turn dynamic credential tags into fixed algorithm defaults", () => {
  const [facts] = model().security();
  const byApi = new Map(facts!.crypto!.map((op) => [op.api, op]));
  const [selection] = byApi.get(`${PRIVATE}::new`)?.algorithm ?? [];
  assert.ok(selection && "from" in selection);
  assert.equal(selection.from, 1);
  assert.deepEqual(Object.keys(selection.names).sort(), ["Eddsa", "Es256"]);
  assert.deepEqual(byApi.get(`${PRIVATE}().sign_and_encode`)?.algorithm, [{ fromKey: true }]);
  assert.deepEqual(byApi.get(`${COSE}::try_from`)?.algorithm, [{ fromKey: true }]);
  assert.equal(byApi.get(`${PRIVATE}().sign_and_encode`)?.payload, 0);
  assert.equal(byApi.get(`${PRIVATE}().to_cbor`)?.operation, "key-export");
  assert.equal(facts!.rust?.returns?.[`${PRIVATE}::from_cbor`]?.fallible, true);
  assert.match("opensk::Ctap::new", new RegExp(facts!.rust!.notPublicKey!));
});

test("qualified and aliased OpenSK key APIs, typed receivers, and local lookalikes", { skip: CLI ? false : "set CODEMOD_BIN" }, () => {
  const { uses, failures } = run("probe.ts", "fixtures/app");
  assert.deepEqual(failures, []);
  const expected = [
    [`${PRIVATE}::new`, "keygen", "unknown", null],
    [`${PRIVATE}::new_ecdsa`, "keygen", "ECDSA", 256],
    [`${PRIVATE}::get_pub_key`, "key-export", "unknown", null],
    [`${PRIVATE}::sign_and_encode`, "sign", "unknown", null],
    [`${PRIVATE}::to_cbor`, "key-export", "unknown", null],
    [`${PRIVATE}::from_cbor`, "key-import", "unknown", null],
    [`${PRIVATE}::export`, "key-export", "unknown", null],
    [`${COSE}::from_ecdh_public_key`, "key-export", "ECDH", 256],
    [`${COSE}::from_ecdsa_public_key`, "key-export", "ECDSA", 256],
    [`${COSE}::try_from`, "key-import", "unknown", null],
    [`${COSE}::try_into_ecdh_public_key`, "key-import", "ECDH", 256],
    [`${COSE}::from_ed25519_public_key`, "key-export", "EdDSA", 256],
  ].map(([api, ...rest]) => [`opensk::${api}`, ...rest]);
  assert.deepEqual(uses.sort(), expected.sort());
});
