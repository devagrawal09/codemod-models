import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { OSCRYPTO_PKCS1 } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (oscrypto 1.3.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("generate_pair has no default size; OAEP is SHA-1; TLSSession allows TLS 1.0 when protocol is omitted", () => {
  assert.equal(ops("asymmetric.generate_pair").algorithm!.some((rule) => "absent" in rule), false);
  assert.deepEqual(ops("asymmetric.generate_pair").keySize, { arg: 1, option: "bit_size" });
  const oaep = ops("asymmetric.rsa_oaep_encrypt").algorithm!.find((rule) => "fixed" in rule)!;
  assert.ok("fixed" in oaep);
  assert.equal(oaep.fixed.algorithm, "RSAES-OAEP with SHA-1");
  assert.equal((OSCRYPTO_PKCS1["sha1"] as { algorithm: string }).algorithm, "RSASSA-PKCS1-v1_5 with SHA-1");
  const tls = facts!.switches!.find((sw) => sw.api === "tls.TLSSession" && sw.concern === "tls-version")!;
  assert.equal(tls.unsafe, "absent");
});
