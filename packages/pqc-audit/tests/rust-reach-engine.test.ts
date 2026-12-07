import assert from "node:assert/strict";
import { homedir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";
import type { ReachView } from "../src/report.ts";

test("Rust reach distinguishes binary, export, handler and test roots from lookalikes", { skip: !CLI && "set CODEMOD_BIN to a codemod 2.1 CLI" }, () => {
  const out = run("../workflow.ts", "fixtures/rust-reach", { output: "full", js: "[]", ts: "[]", tsx: "[]", py: "[]" }, {
    RUSTUP_HOME: process.env.RUSTUP_HOME ?? join(homedir(), ".rustup"),
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  const findings: { file: string; line: number; api: string; reach: ReachView }[] = out.report.findings;
  const byFn = (name: string) => {
    const matches = findings.filter((f) => f.reach.function === name && f.api.startsWith("ring::"));
    assert.ok(matches.length > 0, `missing reach for ${name}: ${JSON.stringify(findings)}`);
    return matches.map((f) => f.reach);
  };
  const [sign] = byFn("sign");
  assert.equal(sign!.status, "entry-point");
  assert.deepEqual(sign!.entries[0]?.chain.map((link) => link.name), ["main", "helper", "sign"]);
  assert.deepEqual(sign!.entries[0]?.chain.map((link) => link.callSite?.line ?? null), [2, 4, null]);

  const [pubApi] = byFn("public_api");
  assert.equal(pubApi!.status, "entry-point");
  assert.ok(pubApi!.entries.some(({ reason }) => reason.some((label) => label.startsWith("export "))));
  assert.ok(pubApi!.entries.some(({ chain }) => chain[0]?.file === "src/main.rs" && chain.at(-1)?.file === "src/lib.rs"));
  assert.ok(pubApi!.entries.every(({ chain }) => chain[0]?.name !== "exercise"));

  const [tested] = byFn("tested");
  assert.equal(tested!.status, "test-only");
  assert.deepEqual(tested!.entries[0]?.chain.map((link) => link.name), ["exercise", "tested"]);
  for (const name of ["fixture", "gated"]) assert.equal(byFn(name)[0]!.status, "test-only", name);
  assert.deepEqual(byFn("mixed").map((reach) => reach.status), ["test-only", "entry-point"]);
  assert.equal(byFn("test_edge")[0]!.status, "test-only");
  assert.deepEqual(byFn("dual_edge")[0]!.entries[0]?.chain.map((link) => link.name), ["gated_caller", "production_hop", "dual_edge"]);
  for (const name of ["orphan", "main", "binary_pub", "not_public_api", "crate_only", "cfg_lookalike"]) {
    assert.equal(byFn(name)[0]!.status, "no-callers", name);
  }

  for (const [name, label] of [["actix_handler", /actix_web::get/], ["poem_handler", /poem::handler/], ["axum_handler", /Axum GET handler/], ["<closure>", /Axum GET handler/]] as const) {
    const reach = byFn(name)[0]!;
    assert.equal(reach.status, "entry-point", name);
    assert.match(reach.entries[0]?.reason.join(", ") ?? "", label);
  }
  assert.equal(byFn("not_a_handler")[0]!.status, "called");
});
