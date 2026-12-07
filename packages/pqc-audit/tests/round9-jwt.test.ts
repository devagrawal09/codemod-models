import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { crateVersions, pickRust } from "@codemod-models/crypto-inventory-1";
import { jsonwebtokenCrate as jwt11 } from "@codemod-models/jsonwebtoken-crate-11";
import { jsonwebtokenCrate as jwt12 } from "@codemod-models/jsonwebtoken-crate-12";
import { CLI, run } from "./harness.ts";

test("a pinned v11.1 Rust manifest selects the v11 facts, leaving v12 and unknown versions unchanged", () => {
  const models = [...jwt11().security(), ...jwt12().security()];
  const versions = crateVersions("src/lib.rs", (path) =>
    path === "Cargo.toml" ? readFileSync(new URL("./fixtures/round9-jwt/Cargo.toml", import.meta.url), "utf8") : null);
  assert.deepEqual(versions, { jsonwebtoken: "11.1.0" });
  assert.equal(pickRust(models, versions)[0], models[0]);
  assert.equal(pickRust(models, { jsonwebtoken: "12.0.0" })[0], models[1]);
  assert.equal(pickRust(models)[0], models[1]);
});

test("the audit separates Rust JWT inspection/import/verification and does not assert withAuth verifies", { skip: !CLI }, () => {
  const out = run("../workflow.ts", "fixtures/round9-jwt", { output: "full" });
  assert.deepEqual(out.coverage.failures.rust, []);
  assert.deepEqual(out.coverage.failures.typescript ?? [], []);
  const uses = out.observations.rustUses.filter((use: any) => use.file === "src/lib.rs");
  assert.deepEqual(uses.map((use: any) => [use.line, use.api, use.operation, use.family, use.proposed]), [
    [4, "jsonwebtoken::decode_header", "other", "unknown", "needs_validation"],
    [8, "jsonwebtoken::DecodingKey::from_jwk", "key-import", "unknown", "needs_validation"],
    [9, "jsonwebtoken::decode", "jwt-verify", "unknown", "needs_validation"],
  ]);
  const sessionUses = out.observations.uses.filter((use: any) => use.file === "src/session.tsx");
  assert.deepEqual(sessionUses.map((use: any) => [use.api, use.operation, use.proposed]), [
    ["@workos-inc/authkit-nextjs.withAuth", "other", "out_of_scope"],
  ]);
});
