import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();

test("every Api path and inert name is in the published package's surface (bcrypt 5.1.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("no public-key operation: every call is out of scope, and the model says why", () => {
  assert.ok(facts!.none);
  assert.deepEqual(facts!.crypto!.filter((op) => op.scope !== "symmetric"), []);
});
