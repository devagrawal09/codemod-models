import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, json, run } from "./harness.ts";
import { rcgen } from "../src/index.ts";

test("key generation and self-signed certificates share the versioned default", () => {
  const facts = rcgen().security().map(({ library, crypto }) => [
    library.modeledFor,
    ...["KeyPair::generate", "generate_simple_self_signed"].map((api) => {
      const rule = crypto?.find((op) => op.api === api)?.algorithm?.[0];
      return rule && "default" in rule && rule.default !== "symmetric" ? rule.default.algorithm : null;
    }),
  ]);
  assert.deepEqual(facts, [
    ["<0.14.11", "ECDSA P-256 with SHA-256", "ECDSA P-256 with SHA-256"],
    [">=0.14.11", "ECDSA P-384 with SHA-384", "ECDSA P-384 with SHA-384"],
  ]);
});

test("every documented call shape in the fixture is what the crate's facts say it is", { skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  assert.deepEqual(output.lines, json("expected.json"));
});
