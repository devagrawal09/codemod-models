import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { isAbsolute, join } from "node:path";
import { test } from "node:test";
import { CLI, run } from "./harness.ts";

test("Rust SSH exports follow a declared Russh Vec element through a loop or iterator", { skip: !CLI && "set CODEMOD_BIN" }, (t) => {
  // The harness replaces HOME. Resolve the installed toolchain first so the CLI doesn't
  // have to use a rustup shim in that new HOME. The sysroot is needed for the `await?` flow.
  const sysroot = execFileSync(process.env.RUSTC || "rustc", ["--print", "sysroot"], {
    encoding: "utf8",
    env: { ...process.env, RUSTUP_AUTO_INSTALL: "0" },
  }).trim();
  assert.ok(isAbsolute(sysroot), "rustc must report an absolute sysroot");
  const cargoHome = mkdtempSync(join(tmpdir(), "pqc-russh-empty-cargo-"));
  t.after(() => rmSync(cargoHome, { recursive: true, force: true }));
  const out = run("../workflow.ts", "fixtures/rust-privatekey-provenance", { output: "full" }, {
    RUSTC: join(sysroot, "bin", process.platform === "win32" ? "rustc.exe" : "rustc"),
    // Exercise the producer-annotation path without Cargo or cached Russh sources.
    CARGO: join(cargoHome, "missing-cargo"),
    CARGO_HOME: cargoHome,
  });
  assert.deepEqual(out.coverage.failures.rust, []);
  const exports = out.observations.rustUses.filter((use: any) => use.operation === "key-export");
  assert.deepEqual(exports.map((use: any) =>
    [use.file, use.line, use.api, use.protocol, use.family, use.proposed]), [
    ["src/client.rs", 8, "russh::keys::PublicKey::to_openssh", "SSH", "unknown", "needs_validation"],
    ["src/client.rs", 15, "russh::keys::PublicKey::to_openssh", "SSH", "unknown", "needs_validation"],
  ]);
  assert.ok(exports.every((use: any) => use.typeEvidence.probes.producer === "src/keys.rs:3"));
});
