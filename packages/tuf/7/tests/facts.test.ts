import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (tuf 7.0.1)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("sign follows the signer", () => {
  assert.deepEqual(ops("api.metadata.Metadata().sign").algorithm![0], { fromKey: true });
});
