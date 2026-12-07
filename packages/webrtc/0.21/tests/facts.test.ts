import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("security() names a library", () => {
  const facts = model().security();
  assert.ok(facts.length >= 1);
  assert.equal(typeof facts[0].library.name, "string");
  assert.ok(facts[0].library.name.length > 0);
});

test("building a connection does not unconditionally generate a P-256 certificate", () => {
  const [facts] = model().security();
  assert.ok(facts.rust!.exports!.includes("peer_connection::RTCCertificate"));
  assert.ok(!facts.rust!.constants!.some((item) => /RTCConfiguration|RTCPeerConnection/.test(item.pattern)));
  const build = facts.crypto!.find((op) => op.api === "peer_connection::PeerConnectionBuilder().build")!;
  assert.equal(build.algorithm, undefined);
  assert.match(build.note!, /no certificates/);
  assert.equal(facts.crypto!.find((op) => op.api === "peer_connection::RTCCertificate::from_pkcs8")!.key, 3);
});
