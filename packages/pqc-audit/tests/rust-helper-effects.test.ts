import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust helper effects cross an invoked callback, not a deferred callback or future", { skip: !CLI && "set CODEMOD_BIN" }, () => {
  const sysroot = execFileSync(process.env.RUSTC || "rustc", ["--print", "sysroot"], {
    encoding: "utf8",
    env: { ...process.env, RUSTUP_AUTO_INSTALL: "0" },
  }).trim();
  const out = run("../workflow.ts", "fixtures/rust-helper-effects", { output: "full" }, {
    RUSTC: join(sysroot, "bin", process.platform === "win32" ? "rustc.exe" : "rustc"),
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  const wrappers = out.observations.rustUses.filter((use: any) => use.localCaller && use.operation === "jwt-verify");
  const site = (file: string, line: number) => wrappers.find((use: any) => use.file === file && use.line === line);
  const provider = "provider/src/lib.rs";
  const app = "app/src/lib.rs";
  const route = site(app, 4);
  assert.equal(route?.api, "verify_to_response");
  assert.deepEqual(route.localCaller.via.map(({ api }: { api: string }) => api), ["verify_token", "retry", "verify"]);
  assert.equal(route.localCaller.sinks[0].line, 7);
  assert.equal(site(app, 11)?.localCaller.sinks[0].line, 28);
  assert.deepEqual(wrappers.filter((use: any) => use.file === app).map((use: any) => use.line).sort((a: number, b: number) => a - b), [4, 11]);
  assert.ok(wrappers.every((use: any) => use.family === "unknown" && use.algorithm === null && use.proposed === "needs_validation"));
  assert.equal(site(provider, 47)?.reach.status, "test-only");
  assert.equal(site(provider, 52), undefined);
  assert.equal(site(provider, 58), undefined);
});
