import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();

test("every Api path and inert name is in the published package's surface (asn1crypto 1.5.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("no public-key operation", () => {
  assert.ok(facts!.none);
  assert.equal(facts!.crypto, undefined);
});
