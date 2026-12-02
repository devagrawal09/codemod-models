import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { errorOf, inStep, project } from "./harness.ts";

const SOURCE = { "src/main.rs": `use axum::Router;\nfn app() -> Router { Router::new() }` };
const routers = () => axum().findRouters(parseFile("src/main.rs").root()).length;

describe("version check", () => {
  test("a crate on axum 0.8 is read", async () => {
    assert.equal(await inStep(routers, project(SOURCE, "0.8.1")), 1);
  });

  test("a crate on another version throws, naming the manifest and the version", async () => {
    assert.match(await errorOf(routers, project(SOURCE, "0.7")), /src\/main\.rs: this model reads Axum 0\.8, but Cargo\.toml declares axum 0\.7/);
  });

  test("Cargo.lock decides what a loose requirement installs", async () => {
    const lock = `[[package]]\nname = "axum"\nversion = "0.7.9"\n`;
    assert.match(await errorOf(routers, { ...project(SOURCE, ">=0.7"), "Cargo.lock": lock }), /declares axum >=0\.7 \(0\.7\.9 installed\)/);
  });

  test("a workspace dependency is read from the workspace's manifest", async () => {
    const out = await inStep(() => axum().findRouters(parseFile("server/src/main.rs").root()).length, {
      "Cargo.toml": `[workspace]\nmembers = ["server"]\n\n[workspace.dependencies]\naxum = { version = "0.8.4", features = ["ws"] }\n`,
      "server/Cargo.toml": `[package]\nname = "server"\nversion = "0.1.0"\n\n[dependencies]\naxum = { workspace = true }\n`,
      "server/src/main.rs": SOURCE["src/main.rs"],
    });
    assert.equal(out, 1);
  });

  test("checkVersion: false reads any crate", async () => {
    assert.equal(await inStep(() => axum({ checkVersion: false }).findRouters(parseFile("src/main.rs").root()).length, project(SOURCE, "0.7")), 1);
  });

  test("an unknown option throws", async () => {
    assert.match(await errorOf(() => axum({ check: false } as never), project(SOURCE)), /unknown option `check`/);
  });
});
