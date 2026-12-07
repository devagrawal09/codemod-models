import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (oauthlib 4.0.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("Client defaults to HMAC-SHA1; JWT helpers are fixed RS256; no post-quantum alg", () => {
  const absent = ops("oauth1.Client").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default, "symmetric");
  assert.equal(absent.note?.includes("HMAC-SHA1"), true);
  const signed = ops("common.generate_signed_token").algorithm![0]!;
  assert.ok("fixed" in signed);
  assert.equal(signed.fixed.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal(ops("oauth2.rfc6749.clients.service_application.ServiceApplicationClient().prepare_request_body").note?.includes("RS256"), true);
  assert.equal(JSON.stringify(facts).includes("ML-DSA"), false);
  assert.ok(facts!.guards!.some((guard) => guard.api === "common.verify_signed_token"));
});
