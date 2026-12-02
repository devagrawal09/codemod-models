import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { changesOf, errorOf, project } from "./harness.ts";

const main = (body: string) => project({ "src/main.rs": body });

describe("edits", () => {
  test("setPath changes the literal, keeping its kind of string", async () => {
    const out = await changesOf(() => {
      const { findRoutes, setPath } = axum();
      commitChanges(findRoutes(parseFile("src/main.rs").root()).flatMap((r) => setPath(r, r.path!.replace("{id}", "{user_id}"))));
    }, main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/u/{id}", get(a)).route(r#"/v/{id}"#, get(b)) }`));
    assert.equal(out["src/main.rs"], `use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/u/{user_id}", get(a)).route(r#"/v/{user_id}"#, get(b)) }`);
  });

  test("setPath with a function rewrites the parts, and changes a const once", async () => {
    const out = await changesOf(() => {
      const { findRoutes, setPath } = axum();
      const [route] = findRoutes(parseFile("src/main.rs").root());
      commitChanges(setPath(route, (parts) => parts.map((p) => (p.kind === "text" ? { ...p, text: p.text.toUpperCase() } : p))));
    }, main(`use axum::{routing::get, Router};\nconst P: &str = "/users/{id}";\nfn app() -> Router { Router::new().route(P, get(a)) }`));
    assert.match(out["src/main.rs"]!, /const P: &str = "\/USERS\/\{id\}";/);
  });

  test("setPath with parts doubles braces in text", async () => {
    const out = await changesOf(() => {
      const { findRoutes, setPath } = axum();
      const [route] = findRoutes(parseFile("src/main.rs").root());
      commitChanges(setPath(route, (parts) => [{ kind: "text", text: "/{raw}/" }, ...parts.slice(1)]));
    }, main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/x/{id}", get(a)) }`));
    assert.match(out["src/main.rs"]!, /route\("\/\{\{raw\}\}\/\{id\}"/);
  });

  test("setPath throws on a path built at run time", async () => {
    const err = await errorOf(() => {
      const { findRoutes, setPath } = axum();
      setPath(findRoutes(parseFile("src/main.rs").root())[0], "/x");
    }, main(`use axum::{routing::get, Router};\nfn app(p: &str) -> Router { Router::new().route(&format!("/{p}"), get(a)) }`));
    assert.match(err, /src\/main\.rs:2:\d+: this path is built at run time/);
  });

  test("removeRoute drops the call from its chain", async () => {
    const out = await changesOf(() => {
      const { findRoutes, removeRoute } = axum();
      commitChanges(removeRoute(findRoutes(parseFile("src/main.rs").root()).find((r) => r.path === "/b")!));
    }, main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/a", get(a)).route("/b", get(b)).route("/c", get(c)) }`));
    assert.equal(out["src/main.rs"], `use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/a", get(a)).route("/c", get(c)) }`);
  });

  test("addRoute appends to the chain and imports the method function", async () => {
    const out = await changesOf(() => {
      const { findRouters, addRoute } = axum();
      commitChanges(addRoute(findRouters(parseFile("src/main.rs").root())[0], { path: "/health", method: "GET", handler: "health" }));
    }, main(`use axum::{routing::post, Router};\nfn app() -> Router {\n    Router::new()\n        .route("/a", post(a))\n}`));
    assert.equal(out["src/main.rs"], `use axum::{routing::post, Router};\nuse axum::routing::get;\nfn app() -> Router {\n    Router::new()\n        .route("/a", post(a))\n        .route("/health", get(health))\n}`);
  });

  test("addLayer appends a layer", async () => {
    const out = await changesOf(() => {
      const { findRouters, addLayer } = axum();
      commitChanges(addLayer(findRouters(parseFile("src/main.rs").root())[0], "TraceLayer::new_for_http()"));
    }, main(`use axum::{routing::get, Router};\nfn app() -> Router {\n    Router::new()\n        .route("/a", get(a))\n}`));
    assert.match(out["src/main.rs"]!, /\.route\("\/a", get\(a\)\)\n {8}\.layer\(TraceLayer::new_for_http\(\)\)\n\}/);
  });
});
