// OpenSK-shaped wasefire calls, without the engine. The classifier is src/rust-pass.ts.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { wasefire } from "../../wasefire/0.8/src/index.ts";
import { applyRustGaps, classifyRustSource, type RustGapUse } from "../src/rust-pass.ts";

const libraries = wasefire().security();
const source = (name: string) => readFileSync(new URL(`fixtures/rust/${name}`, import.meta.url), "utf8");
const at = (name: string, needle: string) => {
  const text = source(name);
  const index = text.indexOf(needle);
  assert.notEqual(index, -1, needle);
  return text.slice(0, index).split("\n").length;
};
const row = (use: RustGapUse) => `${use.operation} ${use.proposed} ${use.family}/${use.algorithm}/${use.key_bits}`;
const useAt = (name: string, needle: string) => {
  const uses = classifyRustSource(name, source(name), libraries);
  const line = at(name, needle);
  const hit = uses.find((use) => use.line === line);
  assert.ok(hit, `${name}:${line} ${needle} missing from ${uses.map((use) => `${use.line} ${use.api}`).join(", ")}`);
  return hit;
};

test("ecdsa.rs: curve from the tuple field, public and export are key-export", () => {
  const generate = useAt("ecdsa.rs", "Private::generate()");
  assert.equal(row(generate), "keygen confirmable ECDSA/ECDSA P-256 with SHA-256/256");
  assert.match(generate.typeEvidence.how, /tuple field 0/);
  assert.match(generate.typeEvidence.how, /SecretKey/);
  const sign = classifyRustSource("ecdsa.rs", source("ecdsa.rs"), libraries).find((use) => use.inFunction === "sign" && use.method === "sign");
  assert.ok(sign, "multiline self.0.sign");
  assert.equal(row(sign), "sign confirmable ECDSA/ECDSA P-256 with SHA-256/256");
  assert.match(sign.typeEvidence.how, /tuple field 0 of SecretKey/);
  const pub = useAt("ecdsa.rs", ".public()");
  assert.equal(row(pub), "key-export confirmable ECDSA/ECDSA P-256 with SHA-256/256");
  assert.equal(pub.api, "wasefire::crypto::ecdsa::Private::public");
  const exported = useAt("ecdsa.rs", "self.0.export()");
  assert.equal(row(exported), "key-export confirmable ECDSA/ECDSA P-256 with SHA-256/256");
  const publicExport = useAt("ecdsa.rs", "self.0.export(x, y)");
  assert.equal(publicExport.api, "wasefire::crypto::ecdsa::Public::export");
  assert.equal(publicExport.family, "ECDSA");
  assert.equal(publicExport.key_bits, 256);
});

test("ecdh.rs: Shared::new is key-agreement, curve from the private key's field", () => {
  const agree = useAt("ecdh.rs", "Shared::new(");
  assert.equal(row(agree), "key-agreement confirmable ECDH/ECDH P-256/256");
  assert.equal(agree.function, "key_exchange");
  assert.match(agree.typeEvidence.how, /self\.0|tuple field/);
  const pub = useAt("ecdh.rs", ".public()");
  assert.equal(pub.operation, "key-export");
  assert.equal(pub.family, "ECDH");
  assert.equal(pub.key_bits, 256);
  const exported = useAt("ecdh.rs", "self.0.export(secret)");
  assert.equal(row(exported), "key-export confirmable ECDH/ECDH P-256/256");
  assert.equal(exported.api, "wasefire::crypto::ecdh::Shared::export");
});

test("ed25519.rs: the module fixes Ed25519; public and export are still tracked", () => {
  const generate = useAt("ed25519.rs", "Private::generate()");
  assert.equal(row(generate), "keygen confirmable EdDSA/Ed25519/256");
  const sign = useAt("ed25519.rs", "self.0.sign(");
  assert.equal(row(sign), "sign confirmable EdDSA/Ed25519/256");
  const pub = useAt("ed25519.rs", ".public()");
  assert.equal(row(pub), "key-export confirmable EdDSA/Ed25519/256");
  const exported = useAt("ed25519.rs", "self.0.export()");
  assert.equal(exported.operation, "key-export");
  assert.equal(exported.algorithm, "Ed25519");
  const publicExport = useAt("ed25519.rs", "self.0.export(x)");
  assert.equal(publicExport.api, "wasefire::crypto::ed25519::Public::export");
});

test("a let, a parameter, a return type, a named field, and a hop each carry the curve", () => {
  const field = useAt("declared.rs", "self.key.sign(");
  assert.equal(row(field), "sign confirmable ECDSA/ECDSA P-384 with SHA-384/384");
  assert.match(field.typeEvidence.how, /field key of Holder/);
  const annotated = useAt("declared.rs", "key.sign(b\"m\"");
  assert.equal(annotated.key_bits, 256);
  assert.match(annotated.typeEvidence.how, /let key/);
  const param = useAt("declared.rs", "key.sign(message, &mut [0; 32]");
  assert.equal(param.key_bits, 256);
  assert.match(param.typeEvidence.how, /parameter key/);
  const returned = useAt("declared.rs", "Private::generate()");
  assert.equal(row(returned), "keygen confirmable ECDSA/ECDSA P-256 with SHA-256/256");
  assert.match(returned.typeEvidence.how, /return type of from_return/);
  const hopped = useAt("declared.rs", "key.sign(b\"hop\"");
  assert.equal(hopped.key_bits, 256);
  assert.match(hopped.typeEvidence.how, /from_return/);
  const bare = useAt("declared.rs", "Private::generate().unwrap();");
  assert.equal(bare.proposed, "needs_validation");
  assert.equal(bare.algorithm, "ECDSA");
  assert.equal(bare.key_bits, null);
});

test("applet shared is key-agreement; a Curve variant in the statement fixes the size", () => {
  const bare = useAt("applet.rs", "ecdh::shared(private");
  assert.equal(bare.operation, "key-agreement");
  assert.equal(bare.function, "key_exchange");
  assert.equal(bare.family, "ECDH");
  assert.equal(bare.key_bits, null);
  assert.equal(bare.proposed, "needs_validation");
  const sized = useAt("applet.rs", "ecdh::shared(ecdh::Curve::P256");
  assert.equal(row(sized), "key-agreement confirmable ECDH/ECDH P-256/256");
});

test("a local sign, a trait parameter, and hash are not findings", () => {
  const uses = classifyRustSource("not-a-key.rs", source("not-a-key.rs"), libraries);
  assert.deepEqual(uses, []);
});

test("a scan the inventory left uncurved is patched, and public is added", () => {
  const file = "ecdsa.rs";
  const text = source(file);
  const signLine = classifyRustSource(file, text, libraries).find((use) => use.method === "sign")!.line;
  const agreeFile = "ecdh.rs";
  const agreeText = source(agreeFile);
  const agreeLine = at(agreeFile, "Shared::new(");
  const scan = {
    file,
    uses: [
      {
        line: signLine,
        api: "wasefire::crypto::ecdsa::Private::sign",
        operation: "sign",
        method: "sign",
        family: "ECDSA",
        algorithm: "ECDSA",
        parameters: null,
        key_bits: null,
        function: "signature",
        proposed: "needs_validation",
        blockers: ["curve default: absent"],
        typeEvidence: { how: "path resolved through use import", type: "Private", crate: "wasefire", probes: {} },
      },
    ],
  };
  applyRustGaps(scan, text, libraries);
  assert.equal(scan.uses[0]!.key_bits, 256);
  assert.equal(scan.uses[0]!.algorithm, "ECDSA P-256 with SHA-256");
  assert.equal(scan.uses[0]!.proposed, "confirmable");
  assert.equal(scan.uses.some((use) => use.method === "public" && use.operation === "key-export"), true);
  assert.equal(scan.uses.filter((use) => use.line === signLine).length, 1);
  const agree = {
    file: agreeFile,
    uses: [
      {
        line: agreeLine,
        api: "wasefire::crypto::ecdh::Shared::new",
        operation: "other",
        method: null,
        family: "ECDH",
        algorithm: "ECDH",
        parameters: null,
        key_bits: null,
        function: "key_exchange",
        proposed: "needs_validation",
        blockers: ["curve default: absent"],
        typeEvidence: { how: "path resolved through use import", type: "Shared", crate: "wasefire", probes: {} },
      },
    ],
  };
  applyRustGaps(agree, agreeText, libraries);
  assert.equal(agree.uses[0]!.operation, "key-agreement");
  assert.equal(agree.uses[0]!.key_bits, 256);
  assert.equal(agree.uses[0]!.proposed, "confirmable");
  assert.equal(agree.uses.filter((use) => use.api.endsWith("::new")).length, 1);
});
