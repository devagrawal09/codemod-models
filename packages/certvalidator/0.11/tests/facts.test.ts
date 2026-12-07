import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (certvalidator 0.11.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("validate_tls follows the certificate", () => {
  assert.equal(ops("CertificateValidator().validate_tls").operation, "cert-verify");
  assert.deepEqual(ops("CertificateValidator().validate_tls").algorithm![0], { fromKey: true });
});
