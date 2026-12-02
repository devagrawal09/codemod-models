import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const HEAD = `use axum::{routing::{get, post}, Router};\n`;

/** Each route in `src/main.rs` as `[methods, path, params]`. */
async function routes(body: string) {
  return inStep(
    () => axum().findRoutes(parseFile("src/main.rs").root()).map((r) => [r.methods, r.path, r.params.map((p) => (p.wildcard ? `*${p.name}` : p.name))]),
    project({ "src/main.rs": body }),
  );
}

describe("routes", () => {
  const cases: [string, string, unknown][] = [
    ["a route has its path and its method router's methods", `${HEAD}fn app() -> Router { Router::new().route("/users", get(list).post(create)) }`, [[["GET", "POST"], "/users", []]]],
    ["`{name}` and `{*name}` are captures", `${HEAD}fn app() -> Router { Router::new().route("/users/{id}/files/{*rest}", get(show)) }`, [[["GET"], "/users/{id}/files/{*rest}", ["id", "*rest"]]]],
    ["`:` and `*` are text, and doubled braces are literal braces", `${HEAD}fn app() -> Router { Router::new().route("/a:b/{{x}}/{id}.json", get(show)) }`, [[["GET"], "/a:b/{{x}}/{id}.json", ["id"]]]],
    ["routes added through a let binding and reassignment belong to the router", `${HEAD}fn app() -> Router {\n    let mut r = Router::new();\n    r = r.route("/a", get(a));\n    r.route("/b", post(b))\n}`, [[["GET"], "/a", []], [["POST"], "/b", []]]],
    ["a path in a const is read", `${HEAD}const USERS: &str = "/users/{id}";\nfn app() -> Router { Router::new().route(USERS, get(show)) }`, [[["GET"], "/users/{id}", ["id"]]]],
    ["a path built at run time has none", `${HEAD}fn app(p: &str) -> Router { Router::new().route(&format!("/{p}"), get(show)) }`, [[["GET"], null, []]]],
    ["on() takes its methods from the MethodFilter", `use axum::{routing::{on, MethodFilter}, Router};\nfn app() -> Router { Router::new().route("/x", on(MethodFilter::GET.or(MethodFilter::PUT), h)) }`, [[["GET", "PUT"], "/x", []]]],
    ["route_service serves every method", `${HEAD}fn app() -> Router { Router::new().route_service("/files", ServeDir::new(".")) }`, [[["ANY"], "/files", []]]],
    ["full paths to Axum's functions are read", `fn app() -> axum::Router { axum::Router::new().route("/", axum::routing::get(h)) }`, [[["GET"], "/", []]]],
    ["a local function named get is not Axum's", `use axum::Router;\nfn get(h: H) -> H { h }\nfn app() -> Router { Router::new().route("/", get(h)) }`, [[[], "/", []]]],
    ["routes on a Router parameter are routes", `${HEAD}fn add(r: Router) -> Router { r.route("/p", get(h)) }`, [[["GET"], "/p", []]]],
    ["an aliased import is followed", `use axum::{routing::get as fetch, Router as R};\nfn app() -> R { R::new().route("/x", fetch(h)) }`, [[["GET"], "/x", []]]],
    ["a glob import is followed", `use axum::routing::*;\nuse axum::Router;\nfn app() -> Router { Router::new().route("/x", delete(h)) }`, [[["DELETE"], "/x", []]]],
  ];
  for (const [name, body, expected] of cases) {
    test(name, async () => assert.deepEqual(await routes(body), expected));
  }

  test("a crate renamed in Cargo.toml is followed", async () => {
    const out = await inStep(() => axum().findRoutes(parseFile("src/main.rs").root()).map((r) => r.methods), {
      "Cargo.toml": `[package]\nname = "app"\nversion = "0.1.0"\n\n[dependencies]\nweb = { package = "axum", version = "0.8" }\n`,
      "src/main.rs": `use web::{routing::get, Router};\nfn app() -> Router { Router::new().route("/x", get(h)) }`,
    });
    assert.deepEqual(out, [["GET"]]);
  });

  test("a method router bound to a name is read through it", async () => {
    const out = await routes(`${HEAD}fn app() -> Router {\n    let users = get(list).post(create);\n    Router::new().route("/users", users)\n}`);
    assert.deepEqual(out, [[["GET", "POST"], "/users", []]]);
  });
});
