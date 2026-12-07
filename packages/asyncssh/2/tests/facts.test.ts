import assert from "node:assert/strict";
import { test } from "node:test";
import { checkSurface, json, opsByApi } from "./harness.ts";
import model, { ASYNCSSH_KEY_ALGS } from "../src/index.ts";

const [facts] = model().security();
const ops = opsByApi(facts!);

test("every Api path, declared type and inert name is in the published package's surface (asyncssh 2.24.2)", () => {
  assert.deepEqual(checkSurface(facts!, json("surface.json")), []);
});

test("ssh-rsa generation is 2048 unless key_size is passed; connect prefers the ML-KEM hybrid", () => {
  assert.equal((ASYNCSSH_KEY_ALGS["ssh-rsa"] as { key_bits: number }).key_bits, 2048);
  assert.equal((ASYNCSSH_KEY_ALGS["ssh-ed25519"] as { algorithm: string }).algorithm, "Ed25519");
  assert.deepEqual(ops("generate_private_key").keySize, { arg: -1, option: "key_size" });
  const rules = ops("connect").algorithm!;
  const fallback = rules[1]!;
  assert.ok("absent" in fallback);
  assert.equal(fallback.default.family, "ML-KEM");
  assert.equal(fallback.default.parameters, "X25519+ML-KEM-768");
});
