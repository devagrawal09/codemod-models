import assert from "node:assert/strict";
import { test } from "node:test";
import type { AlgorithmRule, Arg } from "@codemod-models/security-facts-1";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { SAML_SIGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

const absent = (rule: AlgorithmRule): rule is Extract<AlgorithmRule, { absent: unknown }> => "absent" in rule;
const option = (arg: Arg) => (typeof arg === "object" && "option" in arg ? arg.option : undefined);
const asset = (rule: Extract<AlgorithmRule, { absent: unknown }>) => (typeof rule.default === "string" ? rule.default : rule.default.algorithm);

test("every Api path, declared type, guard and inert name is in the published package's surface (pysaml2 7.5.5)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("DefaultSignature is RSA-SHA1 and SHA-1; encryption defaults to TripleDES", () => {
  const rules = ops("xmldsig.DefaultSignature").algorithm!.filter(absent);
  const sign = rules.find((rule) => option(rule.absent[0]!) === "sign_alg")!;
  const dig = rules.find((rule) => option(rule.absent[0]!) === "digest_alg")!;
  assert.equal(asset(sign), "RSASSA-PKCS1-v1_5 with SHA-1");
  assert.equal(asset(dig), "SHA-1");
  assert.equal((SAML_SIGS["SIG_RSA_SHA1"] as { algorithm: string }).algorithm, "RSASSA-PKCS1-v1_5 with SHA-1");
  const enc = ops("sigver.pre_encryption_part").algorithm!.filter(absent).find((rule) => option(rule.absent[0]!) === "msg_enc")!;
  assert.equal(asset(enc), "TripleDES-CBC");
  const tls = facts!.switches!.find((sw) => sw.api === "config.Config().load" && sw.unsafe === "absent")!;
  assert.equal(tls.concern, "tls-verify");
});
