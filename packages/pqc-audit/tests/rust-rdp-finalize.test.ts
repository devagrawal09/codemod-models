import assert from "node:assert/strict";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("IronRDP finalization records conditional protocol evidence, not certificate verification", {
  skip: CLI ? false : "set CODEMOD_BIN to a codemod 2.1 CLI",
}, () => {
  const { observations, coverage } = run("../workflow.ts", "fixtures/rust-rdp-finalize", { output: "full" });
  assert.deepEqual(coverage.failures.rust, []);
  const uses = observations.rustUses as {
    api: string; line: number; operation: string; protocol: string; family: string; proposed: string; blockers: string[];
  }[];
  assert.deepEqual(uses.map(({ api, line, operation, protocol, family, proposed }) => ({ api, line, operation, protocol, family, proposed })), [
    { api: "ironrdp_tokio::connect_finalize", line: 11, operation: "other", protocol: "RDP", family: "unknown", proposed: "needs_validation" },
  ]);
  assert.ok(uses[0]!.blockers.some((blocker) => blocker.includes("only in the negotiated CredSSP/NLA branch")));
});
