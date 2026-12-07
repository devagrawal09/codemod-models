// Own-class method calls are not findings. A typed param of a modeled library type is.
// An unresolved receiver is left as it was. The classifier is pure: no engine.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { cryptography } from "../../cryptography/51/src/index.ts";
import { ethers } from "../../ethers/6/src/index.ts";
import { auditSource, liveUses } from "../src/python.ts";
import { classifyJsSource, receiverAction } from "../src/receivers.ts";

const pyLibs = [...cryptography().security()];
const jsLibs = [...ethers().security()];
const source = (name: string) => readFileSync(new URL(`fixtures/receivers/${name}`, import.meta.url), "utf8");

test("a local class with sign() or encrypt() is not a finding", () => {
  assert.deepEqual(liveUses(auditSource("local.py", source("local.py"), pyLibs)), []);
  const js = classifyJsSource("local.ts", source("local.ts"), jsLibs);
  assert.deepEqual(js.uses, []);
  assert.deepEqual(js.lookalikes, []);
});

test("a typed param of a modeled library type is a finding", () => {
  const uses = liveUses(auditSource("modeled.py", source("modeled.py"), pyLibs));
  assert.equal(uses.length, 1);
  assert.match(uses[0]!.api, /Ed25519PrivateKey\(\)\.sign$/);
  assert.equal(uses[0]!.resolution.via, "declared-type");
  assert.equal(uses[0]!.family, "EdDSA");
  assert.equal(uses[0]!.proposed, "confirmable");
  const js = classifyJsSource("modeled.ts", source("modeled.ts"), jsLibs);
  assert.equal(js.lookalikes.length, 0);
  assert.equal(js.uses.length, 1);
  assert.match(js.uses[0]!.api, /Wallet\(\)\.signMessage$/);
  assert.equal(js.uses[0]!.family, "ECDSA");
  assert.equal(js.uses[0]!.resolution.via, "declared-type");
});

test("an unresolved receiver is unchanged: Python stays unmatched, JavaScript stays a lookalike", () => {
  assert.deepEqual(auditSource("unknown.py", source("unknown.py"), pyLibs).uses, []);
  const js = classifyJsSource("unknown.js", source("unknown.js"), jsLibs);
  assert.deepEqual(js.uses, []);
  assert.deepEqual(js.lookalikes.map((item) => item.name).sort(), ["encrypt", "sign"]);
});

test("the decision: local drops, a modeled type is a finding or stays unconfirmed, unknown stays", () => {
  assert.equal(receiverAction("local", true), "drop");
  assert.equal(receiverAction("local", false), "drop");
  assert.equal(receiverAction("modeled", true), "finding");
  assert.equal(receiverAction("modeled", false), "unconfirmed");
  assert.equal(receiverAction("unknown", false), "unchanged");
  assert.equal(receiverAction("unknown", true), "unchanged");
});
