import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type, guard and inert name is in the published package's surface (python-gnupg 0.5.7)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("gen_key_input defaults to RSA 2048", () => {
  const rule = ops("GPG().gen_key_input").algorithm![0]!;
  assert.ok("absent" in rule);
  assert.equal(rule.default.key_bits, 2048);
  assert.equal(rule.default.family, "RSA");
  assert.equal(facts!.library.modules[0], "gnupg");
  assert.equal(facts!.library.name, "python-gnupg");
});
