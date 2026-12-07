import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";
import model from "../src/index.ts";

const expected: Record<string, string> = {
  "reqwest::Identity::from_pem": "key-import",
  "reqwest::ClientBuilder::https_only": "tls-config",
  "reqwest::ClientBuilder::danger_accept_invalid_certs": "tls-config",
  "reqwest::ClientBuilder::tls_danger_accept_invalid_certs": "tls-config",
  "reqwest::ClientBuilder::identity": "tls-config",
  "reqwest::ClientBuilder::use_rustls_tls": "tls-config",
  "reqwest::ClientBuilder::tls_backend_rustls": "tls-config"
};

test("facts cover the typed operation without fixing an algorithm", () => {
  const [facts] = model().security();
  assert.equal(facts.crypto?.length, Object.keys(expected).length);
  for (const op of facts.crypto ?? []) {
    assert.equal(expected[`reqwest::${op.api.replace("().", "::")}`], op.operation);
    assert.equal(op.algorithm, undefined);
  }
});

test("Rust fixture reports only typed uses", { skip: !CLI }, () => {
  const output = run("probe.ts", "fixtures/app");
  assert.deepEqual(output.failures, []);
  const hits = output.lines.filter((line: string) => !/ (?:import|lookalike) /.test(line));
  assert.deepEqual(hits.map((line: string) => line.split(" ").slice(1, 3).join(" ")).sort(),
    Object.entries(expected).map(([api, operation]) => `${api} ${operation}`).sort());
  assert.ok(hits.every((line: string) => line.endsWith(" unknown/null/null")));
});
