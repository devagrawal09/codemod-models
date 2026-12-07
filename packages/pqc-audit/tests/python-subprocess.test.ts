import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("direct crypto argv needs an imported subprocess launcher and literal selectors", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/python-subprocess", { output: "full", rust: "[]" });
  assert.deepEqual(out.coverage.failures.python ?? [], []);
  assert.deepEqual(out.observations.uses.map((use: any) => [use.line, use.api, use.operation, use.family, use.key_bits]), [
    [5, "ssh-keygen", "keygen", "EdDSA", 256],
    [8, "ssh-keygen", "keygen", "RSA", 3072],
    [9, "ssh-keygen", "keygen", "EdDSA", 256],
    [10, "openssl genpkey", "keygen", "ECDSA", 256],
    [12, "ssh-keygen", "keygen", "EdDSA", 256],
  ]);
});
