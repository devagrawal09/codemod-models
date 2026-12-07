import assert from "node:assert/strict";
import { test } from "node:test";
import model from "../src/index.ts";

test("header inspection is live but distinct from signature verification", () => {
  const [facts] = model().security();
  const excluded = new RegExp(facts.rust!.notPublicKey!);
  assert.equal(excluded.test("jsonwebtoken::decode_header"), false);
  assert.equal(excluded.test("jsonwebtoken::dangerous::insecure_decode"), true);
  assert.equal(facts.crypto?.find(({ api }) => api === "decode_header")?.operation, "other");
  assert.equal(facts.crypto?.find(({ api }) => api === "decode")?.operation, "jwt-verify");
});
