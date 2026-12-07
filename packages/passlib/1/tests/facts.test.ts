import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();

test("every Api path, declared type and inert name is in the published package's surface (passlib 1.9.6)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("no public-key operation", () => {
  assert.ok(facts!.none);
  assert.deepEqual(facts!.crypto!.filter((op) => op.scope !== "symmetric"), []);
});
