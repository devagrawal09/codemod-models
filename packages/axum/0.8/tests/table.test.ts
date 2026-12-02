import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

/** The route table of the first router in `src/main.rs`, as `METHODS path` lines. */
async function table(files: Record<string, string>) {
  return inStep(() => {
    const { findRouters, routeTable } = axum();
    const [router] = findRouters(parseFile("src/main.rs").root());
    return routeTable(router).map((e) => `${e.methods.join(",")} ${e.path}`);
  }, project(files));
}

describe("routeTable", () => {
  test("nested routers add their prefix, and a nested / serves the prefix itself", async () => {
    const out = await table({
      "src/main.rs": `use axum::{routing::get, Router};
fn main() {
    let app = Router::new().route("/", get(home)).nest("/api", api());
}
fn api() -> Router {
    Router::new().route("/", get(index)).route("/users/{id}", get(user))
}`,
    });
    assert.deepEqual(out, ["GET /", "GET /api", "GET /api/users/{id}"]);
  });

  test("merged routers keep their paths", async () => {
    const out = await table({
      "src/main.rs": `use axum::{routing::{get, post}, Router};
fn main() {
    let app = Router::new().merge(Router::new().route("/a", get(a))).route("/b", post(b));
}`,
    });
    assert.deepEqual(out, ["GET /a", "POST /b"]);
  });

  test("a router function in another module is followed", async () => {
    const out = await table({
      "src/main.rs": `mod routes;
use axum::Router;
fn main() {
    let app = Router::new().nest("/v1", routes::v1());
}`,
      "src/routes.rs": `use axum::{routing::get, Router};
pub fn v1() -> Router {
    Router::new().route("/health", get(health))
}`,
    });
    assert.deepEqual(out, ["GET /v1/health"]);
  });

  test("method_not_allowed_fallback and without_v07_checks are router calls, not routes", async () => {
    const out = await table({
      "src/main.rs": `use axum::{routing::get, Router};
fn main() {
    let app = Router::new().without_v07_checks().route("/:literal", get(a)).method_not_allowed_fallback(nope);
}`,
    });
    assert.deepEqual(out, ["GET /:literal"]);
  });

  test("a nest under a path built at run time has no full path", async () => {
    const out = await table({
      "src/main.rs": `use axum::{routing::get, Router};
fn main() {
    let prefix = std::env::var("P").unwrap();
    let app = Router::new().nest(&prefix, Router::new().route("/x", get(x)));
}`,
    });
    assert.deepEqual(out, ["GET null"]);
  });
});
