import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json } from "./harness.ts";
import model from "../src/index.ts";

const [facts] = model().security();

test("every Api path, declared type, guard and inert name is in the published package's surface (itsdangerous 2.2.0)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("no public-key operation: every call is out of scope, and the model says why", () => {
  assert.ok(facts!.none);
  assert.deepEqual(facts!.crypto!.filter((op) => op.scope !== "symmetric"), []);
});

test("loads and unsign are checks", () => {
  assert.deepEqual(facts!.guards!.map((g) => g.api).sort(), ["Serializer().loads", "Signer().unsign", "TimedSerializer().loads", "TimestampSigner().unsign", "URLSafeSerializer().loads", "URLSafeTimedSerializer().loads"]);
});
