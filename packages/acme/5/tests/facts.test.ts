import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (acme 5.10.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("ClientNetwork and DNS validation default to RS256; verify_ssl False is unsafe", () => {
  const absent = ops("client.ClientNetwork").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in absent);
  assert.equal(absent.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  const dns = ops("challenges.DNS().gen_validation").algorithm!.find((rule) => "absent" in rule)!;
  assert.ok("absent" in dns);
  assert.equal(dns.default.algorithm, "RSASSA-PKCS1-v1_5 with SHA-256");
  assert.equal(facts!.switches![0]!.unsafe[0], false);
  assert.equal(JSON.stringify(facts).includes("ML-DSA"), false);
});
