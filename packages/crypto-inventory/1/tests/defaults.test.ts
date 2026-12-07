import assert from "node:assert/strict";
import { test } from "node:test";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { absentApplies, absentFillsSize, fixedApplies, literalKey, sizeDefault } from "../src/defaults.ts";
import { finalize } from "../src/formats.ts";
import { lookup } from "../src/vocab.ts";
import selfsigned5 from "../../../selfsigned/5/src/index.ts";
import selfsigned2 from "../../../selfsigned/2/src/index.ts";
import jsonwebtoken from "../../../jsonwebtoken/9/src/index.ts";
import openid from "../../../openid-client/6/src/index.ts";
import nestjs11 from "../../../nestjs-jwt/11/src/index.ts";
import nestjs12 from "../../../nestjs-jwt/12/src/index.ts";
import nodeRsa1 from "../../../node-rsa/1/src/index.ts";
import nodeRsa2 from "../../../node-rsa/2/src/index.ts";
import jsrsasign from "../../../jsrsasign/11/src/index.ts";
import rcgen from "../../../rcgen/0.14/src/index.ts";
import openpgp from "../../../openpgp/6/src/index.ts";
import nodeJose from "../../../node-jose/2/src/index.ts";
import jose from "../../../jose/6/src/index.ts";

const cose = {
  ES256: { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" as const },
  RS256: { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" as const },
  "-7": { family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature" as const },
  "-257": { family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-256", key_bits: null, function: "signature" as const },
};

test("a fixed rule does not apply when an option was passed; an absent rule applies only when none was", () => {
  assert.equal(fixedApplies(false), true);
  assert.equal(fixedApplies(true), false);
  assert.equal(absentApplies(false), true);
  assert.equal(absentApplies(true), false);
});

test("a size default fills only a matching family, and only when that option was not passed", () => {
  assert.equal(absentFillsSize([1], [0]), true);
  assert.equal(absentFillsSize([{ arg: 1, option: "modulusLength" }], [0]), true);
  assert.equal(absentFillsSize([{ arg: 0, option: "type" }, { arg: 0, option: "curve" }], [{ arg: 0, option: "curve" }, { arg: 0, option: "type" }]), false);
  assert.equal(absentFillsSize([], [0]), false);

  const rsa = { family: "RSA", key_bits: 2048, note: "2048", passed: false };
  const ecdh = { family: "ECDH", key_bits: 256, parameters: "P-256", note: "P-256", passed: false };
  assert.equal(sizeDefault({ family: "unknown", key_bits: null, parameters: null }, [rsa])?.key_bits ?? null, null);
  assert.equal(sizeDefault({ family: "ECDSA", key_bits: null, parameters: null }, [rsa])?.key_bits ?? null, null);
  assert.equal(sizeDefault({ family: "RSA", key_bits: null, parameters: null }, [rsa])?.key_bits, 2048);
  assert.equal(sizeDefault({ family: "RSA", key_bits: null, parameters: null }, [{ ...rsa, passed: true }]), null);
  assert.equal(sizeDefault({ family: "RSA", key_bits: 4096, parameters: null }, [rsa]), null);
  assert.equal(sizeDefault({ family: "ECDH", key_bits: null, parameters: null }, [rsa, ecdh])?.parameters, "P-256");
});

test("an allow-list item may be a number or an enum member, not only a string", () => {
  const minus7 = literalKey({ kind: "unary_expression", operator: "-", argument: { kind: "number", text: "7" } });
  const es256 = literalKey({ kind: "member_expression", property: "ES256" });
  const rs = literalKey({ kind: "string", text: "RS256" });
  const computed = literalKey({ kind: "subscript_expression", index: { kind: "string", text: "-257" } });
  assert.equal(minus7, "-7");
  assert.equal(es256, "ES256");
  assert.equal(rs, "RS256");
  assert.equal(computed, "-257");
  assert.equal(literalKey({ kind: "identifier", text: "algs" }), null);
  const coseAsset = (key: string | null) => {
    const hit = key ? lookup(cose, key) : null;
    return hit && hit !== "symmetric" ? hit : null;
  };
  assert.equal(coseAsset(minus7)?.family, "ECDSA");
  assert.equal(coseAsset(es256)?.algorithm, "ECDSA P-256 with SHA-256");
  assert.equal(coseAsset(computed)?.family, "RSA");
});

test("a library default is marked in the finding's evidence and is not confirmed", () => {
  const use = {
    file: "src/a.ts", line: 4, api: "selfsigned.generate", operation: "keygen", callee: "generate",
    resolution: { status: "module", module: "selfsigned", imported: "generate", via: "import", definedAt: { file: "src/a.ts", line: 1 } },
    function: "signature", family: "RSA", algorithm: "RSASSA-PKCS1-v1_5 with SHA-1", parameters: null, key_bits: 2048, protocol: "X.509",
    algorithmSource: { how: "library default: no keyType", libraryDefault: "no keyType and no keyPair: RSA 2048, SHA-1" },
    proposed: "needs_validation", blockers: ["library default, not an explicit choice in this code"],
  };
  const rust = {
    file: "src/cert.rs", line: 9, api: "rcgen::KeyPair::generate", operation: "keygen", what: "KeyPair::generate()", method: null, inFunction: "main",
    family: "ECDSA", algorithm: "ECDSA P-256 with SHA-256", parameters: "P-256", key_bits: 256, function: "signature", protocol: null,
    typeEvidence: { how: "path resolved through crate path", type: "KeyPair", crate: "rcgen", probes: {} },
    libraryDefault: "the default: ECDSA P-256", proposed: "needs_validation", blockers: ["the default: ECDSA P-256"],
  };
  const output = {
    scope: { name: "t", unit: "repo/t" },
    headers: [],
    observations: { uses: [use], rustUses: [rust], commands: [], lookalikes: [], markers: [], rustImports: [] },
    inventory: { candidates: [], secretFilesNotOpened: [] },
    scanner: "test",
    params: { include: ["**/*"], ts: ["**/*.ts"], js: [], rust: [] },
    coverage: { graph: {}, failures: {}, files: { skipped: {} }, notCovered: [], models: { used: [], notModeled: [], notInApiTable: [] }, notRun: [], filesScanned: 1, candidateFiles: 0, languagesSkipped: [] },
  };
  const done = finalize([{ name: "t", output: output as any }]);
  const js = done.findings.find((finding: any) => finding.evidence.some((item: any) => String(item.description).includes("selfsigned.generate")));
  const rs = done.findings.find((finding: any) => finding.evidence.some((item: any) => String(item.description).includes("rcgen::KeyPair::generate")));
  assert.ok(js);
  assert.ok(rs);
  assert.match(js.evidence.map((item: any) => item.description).join("\n"), /library default: no keyType and no keyPair/);
  assert.match(rs.evidence.map((item: any) => item.description).join("\n"), /library default: the default: ECDSA P-256/);
  assert.equal(js.verdict, "needs_validation");
  assert.equal(rs.verdict, "needs_validation");
});

const absentOf = (security: LibrarySecurity, api: string) =>
  security.crypto?.find((op) => op.api === api)?.algorithm?.find((rule) => "absent" in rule);

test("verified library defaults are absent rules; a conditional or unverified default is not invented", () => {
  const rsa = absentOf(selfsigned5().security()[0]!, "generate");
  assert.ok(rsa);
  assert.equal((rsa!.default as { family: string; key_bits: number }).family, "RSA");
  assert.equal((rsa!.default as { key_bits: number }).key_bits, 2048);

  const size = absentOf(selfsigned2().security()[0]!, "generate");
  assert.equal((size!.default as { key_bits: number }).key_bits, 1024);

  const jwt = absentOf(jsonwebtoken().security()[0]!, "sign");
  assert.equal(jwt!.default, "symmetric");
  assert.match(jwt!.note ?? "", /HS256/);

  const dpop = absentOf(openid().security()[0]!, "randomDPoPKeyPair");
  assert.equal((dpop!.default as { parameters: string }).parameters, "P-256");
  assert.equal(openid().security()[0]!.crypto?.find((op) => op.api === "discovery")?.algorithm?.some((rule) => "absent" in rule), false);

  for (const model of [nestjs11(), nestjs12()]) {
    const register = absentOf(model.security()[0]!, "JwtModule.register");
    assert.equal(register!.default, "symmetric");
    const sign = model.security()[0]!.crypto?.find((op) => op.api === "JwtService().sign");
    assert.equal(sign?.algorithm?.some((rule) => "absent" in rule), false);
    assert.match(sign?.note ?? "", /JWT_MODULE_OPTIONS/);
  }

  assert.equal((absentOf(nodeRsa1().security()[0]!, "default().generateKeyPair")!.default as { key_bits: number }).key_bits, 2048);
  assert.equal((absentOf(nodeRsa2().security()[0]!, "NodeRSA().generateKeyPair")!.default as { key_bits: number }).key_bits, 2048);

  const ecdsa = absentOf(jsrsasign().security()[0]!, "ECDSA");
  assert.equal((ecdsa!.default as { parameters: string }).parameters, "P-256");

  const generate = rcgen().security()[0]!.crypto?.find((op) => op.api === "KeyPair::generate");
  assert.equal((generate?.algorithm?.find((rule) => "absent" in rule)?.default as { parameters: string }).parameters, "P-256");
  assert.equal(generate?.algorithm?.some((rule) => "fixed" in rule), false);

  const pgp = openpgp().security()[0]!.crypto?.find((op) => op.api === "generateKey")?.algorithm ?? [];
  const pgpDefault = pgp.find((rule) => "absent" in rule && "default" in rule && rule.default !== "symmetric" && rule.default.parameters === "Curve25519");
  assert.ok(pgpDefault && "note" in pgpDefault);
  assert.match(pgpDefault.note ?? "", /v6Keys/);
  const pgpRsa = pgp.find((rule) => "absent" in rule && "default" in rule && rule.default !== "symmetric" && rule.default.key_bits === 4096);
  assert.equal((pgpRsa && "default" in pgpRsa && pgpRsa.default !== "symmetric" ? pgpRsa.default.key_bits : null), 4096);

  for (const api of ["JWK.createKey", "JWK.createKeyStore().generate"]) {
    const size = absentOf(nodeJose().security()[0]!, api);
    assert.equal((size!.default as { key_bits: number }).key_bits, 2048);
    assert.equal((size!.default as { family: string }).family, "RSA");
  }

  const pair = jose().security()[0]!.crypto?.find((op) => op.api === "generateKeyPair")?.algorithm ?? [];
  const modulus = pair.find((rule) => "absent" in rule && (rule.default as { family?: string }).family === "RSA");
  const crv = pair.find((rule) => "absent" in rule && (rule.default as { family?: string }).family === "ECDH");
  assert.equal((modulus as { default: { key_bits: number } }).default.key_bits, 2048);
  assert.equal((crv as { default: { parameters: string } }).default.parameters, "P-256");

  const discovery = openid().security()[0]!.crypto?.find((op) => op.api === "discovery");
  assert.equal(discovery?.algorithm?.some((rule) => "absent" in rule), false);
  assert.match(discovery?.note ?? "", /id_token_signing_alg_values_supported/);
  assert.match(discovery?.note ?? "", /not a rule/);
});
