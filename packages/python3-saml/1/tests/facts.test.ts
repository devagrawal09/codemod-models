import assert from "node:assert/strict";
import { test } from "node:test";
import type { AlgorithmRule } from "@codemod-models/security-facts-1";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

const absent = (rule: AlgorithmRule): rule is Extract<AlgorithmRule, { absent: unknown }> => "absent" in rule;
const asset = (rule: Extract<AlgorithmRule, { absent: unknown }>) => (typeof rule.default === "string" ? rule.default : rule.default.algorithm);

test("every Api path, declared type, guard and inert name is in the published package's surface (python3-saml 1.16.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("signing defaults to RSA-SHA256; a missing SigAlg is RSA-SHA1; fingerprints default to SHA-1", () => {
  const sign = ops("saml2.utils.OneLogin_Saml2_Utils.add_sign").algorithm!.find(absent)!;
  assert.equal(asset(sign), "RSASSA-PKCS1-v1_5 with SHA-256");
  const sigalg = ops("saml2.auth.OneLogin_Saml2_Auth().validate_request_signature").algorithm!.find(absent)!;
  assert.equal(asset(sigalg), "RSASSA-PKCS1-v1_5 with SHA-1");
  const fp = ops("saml2.utils.OneLogin_Saml2_Utils.calculate_x509_fingerprint").algorithm!.find(absent)!;
  assert.equal(asset(fp), "SHA-1");
});
