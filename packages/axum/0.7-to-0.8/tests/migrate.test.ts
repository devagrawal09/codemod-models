import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { manifest, migrates, runOn } from "./harness.ts";

const main = (body: string) => ({ "src/main.rs": body });
const logged = (run: Awaited<ReturnType<typeof runOn>>) => run.logs.map((l) => l.line).join("\n");

describe("paths", () => {
  test("captures become {name} and wildcards {*name}", () =>
    migrates(
      main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/users/:id/*rest", get(h)) }\nasync fn h() {}\n`),
      main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/users/{id}/{*rest}", get(h)) }\nasync fn h() {}\n`),
    ));

  test("literal braces are doubled", () =>
    migrates(
      main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/a{b}/:id", get(h)) }\nasync fn h() {}\n`),
      main(`use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/a{{b}}/{id}", get(h)) }\nasync fn h() {}\n`),
    ));

  test("a const path shared by routes changes once", () =>
    migrates(
      main(`use axum::{routing::{get, post}, Router};\nconst USER: &str = "/users/:id";\nfn app() -> Router { Router::new().route(USER, get(h)).route(USER, post(h)) }\nasync fn h() {}\n`),
      main(`use axum::{routing::{get, post}, Router};\nconst USER: &str = "/users/{id}";\nfn app() -> Router { Router::new().route(USER, get(h)).route(USER, post(h)) }\nasync fn h() {}\n`),
    ));

  test("nest paths change too", () =>
    migrates(
      main(`use axum::Router;\nfn app(r: Router) -> Router { Router::new().nest("/orgs/:org", r) }\n`),
      main(`use axum::Router;\nfn app(r: Router) -> Router { Router::new().nest("/orgs/{org}", r) }\n`),
    ));

  test("a root nest becomes merge, a root nest_service becomes fallback_service", () =>
    migrates(
      main(`use axum::Router;\nuse tower_http::services::ServeDir;\nfn app(r: Router) -> Router { Router::new().nest("/", r).nest_service("/", ServeDir::new("dist")) }\n`),
      main(`use axum::Router;\nuse tower_http::services::ServeDir;\nfn app(r: Router) -> Router { Router::new().merge(r).fallback_service(ServeDir::new("dist")) }\n`),
    ));

  test("typed_path attributes change too", () =>
    migrates(
      main(`#[derive(axum_extra::routing::TypedPath)]\n#[typed_path("/users/:id")]\nstruct UserPath { id: u32 }\n`),
      main(`#[derive(axum_extra::routing::TypedPath)]\n#[typed_path("/users/{id}")]\nstruct UserPath { id: u32 }\n`),
    ));

  test("a path built at run time with an old capture is left and reported", async () => {
    const source = `use axum::{routing::get, Router};\nfn app(v: &str) -> Router { Router::new().route(&format!("/{v}/:id"), get(h)) }\nasync fn h() {}\n`;
    const run = await runOn(main(source));
    assert.equal(run.files["src/main.rs"], source);
    assert.match(logged(run), /problem: .*built at run time with 0\.7 captures/);
  });
});

describe("async_trait", () => {
  test("comments above the attribute and the import stay", () =>
    migrates(
      main(`//! Docs.\n//! \`\`\`\n\nuse async_trait::async_trait;\nuse axum::{extract::FromRequestParts, http::request::Parts};\nstruct User;\n// Reads the user.\n#[async_trait]\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`),
      main(`//! Docs.\n//! \`\`\`\n\nuse axum::{extract::FromRequestParts, http::request::Parts};\nstruct User;\n// Reads the user.\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`),
    ));

  test("comes off FromRequestParts impls, with axum's re-export", () =>
    migrates(
      main(`use axum::{async_trait, extract::FromRequestParts, http::request::Parts};\nstruct User;\n#[async_trait]\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`),
      main(`use axum::{extract::FromRequestParts, http::request::Parts};\nstruct User;\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`),
    ));

  test("the async-trait crate goes when nothing uses it any more", () =>
    migrates(
      { "Cargo.toml": manifest(`async-trait = "0.1"\n`), ...main(`use async_trait::async_trait;\nuse axum::{extract::FromRequestParts, http::request::Parts};\nstruct User;\n#[async_trait]\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`) },
      { "Cargo.toml": manifest().replace('"0.7"', '"0.8"'), ...main(`use axum::{extract::FromRequestParts, http::request::Parts};\nstruct User;\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = ();\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, ()> { Ok(User) }\n}\n`) },
    ));

  test("on other traits, axum's re-export becomes the async-trait crate's", () =>
    migrates(
      main(`#[axum::async_trait]\ntrait Store { async fn get(&self) -> u32; }\n`),
      { "Cargo.toml": manifest(`async-trait = "0.1"\n`).replace('"0.7"', '"0.8"'), ...main(`#[async_trait::async_trait]\ntrait Store { async fn get(&self) -> u32; }\n`) },
    ));
});

describe("Option extractors", () => {
  test("one 0.8 can't extract becomes a Result and .ok()", () =>
    migrates(
      main(`use axum::extract::Query;\nasync fn h(q: Option<Query<Params>>) {\n    let _ = q;\n}\n`),
      main(`use axum::extract::Query;\nuse axum::extract::rejection::QueryRejection;\nasync fn h(q: Result<Query<Params>, QueryRejection>) {\n    let q = q.ok();\n    let _ = q;\n}\n`),
    ));

  test("one 0.8 still extracts stays, with a warning", async () => {
    const source = `use axum::extract::Path;\nasync fn h(p: Option<Path<u32>>) {}\n`;
    const run = await runOn(main(source));
    assert.equal(run.files["src/main.rs"], source);
    assert.match(logged(run), /warning: .*Option<Path<u32>> now is None only when it is absent/);
  });

  test("exactOptional rewrites those too", () =>
    migrates(
      main(`use axum::extract::Path;\nasync fn h(p: Option<Path<u32>>) {\n    let _ = p;\n}\n`),
      main(`use axum::extract::Path;\nuse axum::extract::rejection::PathRejection;\nasync fn h(p: Result<Path<u32>, PathRejection>) {\n    let p = p.ok();\n    let _ = p;\n}\n`),
      { exactOptional: "true" },
    ));

  test("a mut binding keeps mut on the let", () =>
    migrates(
      main(`use axum::Form;\nasync fn h(mut f: Option<Form<Params>>) {\n    f.take();\n}\n`),
      main(`use axum::Form;\nuse axum::extract::rejection::FormRejection;\nasync fn h(f: Result<Form<Params>, FormRejection>) {\n    let mut f = f.ok();\n    f.take();\n}\n`),
    ));

  test("the crate's own extractor uses its impl's Rejection", () =>
    migrates(
      main(`use axum::{async_trait, extract::FromRequestParts, http::{request::Parts, StatusCode}};\nstruct User;\n#[async_trait]\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = StatusCode;\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, StatusCode> { Ok(User) }\n}\nasync fn h(user: Option<User>) {\n    let _ = user;\n}\n`),
      main(`use axum::{extract::FromRequestParts, http::{request::Parts, StatusCode}};\nstruct User;\nimpl<S: Send + Sync> FromRequestParts<S> for User {\n    type Rejection = StatusCode;\n    async fn from_request_parts(_: &mut Parts, _: &S) -> Result<Self, StatusCode> { Ok(User) }\n}\nasync fn h(user: Result<User, StatusCode>) {\n    let user = user.ok();\n    let _ = user;\n}\n`),
    ));
});

describe("Option extractors, not", () => {
  test("parameters of sync closures and references are left alone", () =>
    migrates(
      main(`use axum::http::HeaderMap;\nfn layer() { on_eos(|t: Option<&HeaderMap>| {}); }\nfn f(h: Option<HeaderMap>) {}\n`),
      main(`use axum::http::HeaderMap;\nfn layer() { on_eos(|t: Option<&HeaderMap>| {}); }\nfn f(h: Option<HeaderMap>) {}\n`),
    ));
});

describe("Host", () => {
  test("moves to axum-extra, which the crate now depends on", () =>
    migrates(
      main(`use axum::extract::{Host, Query};\nasync fn h(Host(host): Host, q: Query<Params>) {}\n`),
      { "Cargo.toml": manifest(`axum-extra = "0.10"\n`).replace('axum = "0.7"', 'axum = "0.8"'), ...main(`use axum::extract::Query;\nuse axum_extra::extract::Host;\nasync fn h(Host(host): Host, q: Query<Params>) {}\n`) },
    ));
});

describe("WebSockets", () => {
  test("message payloads are converted with .into()", () =>
    migrates(
      main(`use axum::extract::ws::{Message, WebSocket};\nasync fn h(mut socket: WebSocket, text: String) {\n    socket.send(Message::Text(text)).await.ok();\n    socket.send(Message::Text("hi".into())).await.ok();\n}\n`),
      main(`use axum::extract::ws::{Message, WebSocket};\nasync fn h(mut socket: WebSocket, text: String) {\n    socket.send(Message::Text(text.into())).await.ok();\n    socket.send(Message::Text("hi".into())).await.ok();\n}\n`),
    ));

  test("a close frame's reason is converted, unwrapping Cow::from", () =>
    migrates(
      main(`use axum::extract::ws::{CloseFrame, Message};\nuse std::borrow::Cow;\nfn bye() -> Message { Message::Close(Some(CloseFrame { code: 1000, reason: Cow::from("Goodbye") })) }\n`),
      main(`use axum::extract::ws::{CloseFrame, Message};\nuse std::borrow::Cow;\nfn bye() -> Message { Message::Close(Some(CloseFrame { code: 1000, reason: "Goodbye".into() })) }\n`),
    ));

  test("close() becomes sending a Close message on a mut socket", () =>
    migrates(
      main(`use axum::extract::ws::WebSocket;\nasync fn h(socket: WebSocket) {\n    socket.close().await.ok();\n}\n`),
      main(`use axum::extract::ws::WebSocket;\nuse axum::extract::ws::Message;\nasync fn h(mut socket: WebSocket) {\n    socket.send(Message::Close(None)).await.ok();\n}\n`),
    ));
});

describe("serve", () => {
  test("tcp_nodelay(true) becomes a tap_io on the listener", () =>
    migrates(
      main(`use axum::Router;\nasync fn run(listener: tokio::net::TcpListener, app: Router) {\n    axum::serve(listener, app).tcp_nodelay(true).await.unwrap();\n}\n`),
      main(`use axum::Router;\nuse axum::serve::ListenerExt;\nasync fn run(listener: tokio::net::TcpListener, app: Router) {\n    axum::serve(listener.tap_io(|tcp| {\n        let _ = tcp.set_nodelay(true);\n    }), app).await.unwrap();\n}\n`),
    ));
});

describe("Path arity", () => {
  test("a tuple Path with the wrong number of values is reported", async () => {
    const run = await runOn(main(`use axum::{extract::Path, routing::get, Router};\nfn app() -> Router { Router::new().route("/a/:x/:y", get(h)) }\nasync fn h(Path((x,)): Path<(u32,)>) {}\n`));
    assert.match(logged(run), /problem: .*takes 1 values but \/a\/:x\/:y has 2 captures/);
  });
});

describe("Cargo.toml", () => {
  test("every Axum crate moves to its 0.8-era major, keeping the operator", () =>
    migrates(
      { "Cargo.toml": manifest(`axum-extra = { version = "^0.9.4", features = ["typed-header"] }\naxum-macros = "=0.4.2"\n`).replace('axum = "0.7"', 'axum = { version = "0.7.5", features = ["ws"] }'), ...main(`fn main() {}\n`) },
      { "Cargo.toml": manifest(`axum-extra = { version = "^0.10", features = ["typed-header"] }\naxum-macros = "=0.5"\n`).replace('axum = "0.7"', 'axum = { version = "0.8", features = ["ws"] }') },
    ));

  test("axum-extra gets the multipart feature when its Multipart is used", () =>
    migrates(
      { "Cargo.toml": manifest(`axum-extra = "0.9"\n`), ...main(`use axum_extra::extract::Multipart;\nasync fn h(m: Multipart) {}\n`) },
      { "Cargo.toml": manifest(`axum-extra = { version = "0.10", features = ["multipart"] }\n`).replace('axum = "0.7"', 'axum = "0.8"') },
    ));

  test("a workspace's shared versions move too", () =>
    migrates(
      {
        "Cargo.toml": `[workspace]\nmembers = ["api"]\n\n[workspace.dependencies]\naxum = "0.7"\n`,
        "api/Cargo.toml": `[package]\nname = "api"\nversion = "0.1.0"\n\n[dependencies]\naxum.workspace = true\n`,
        "api/src/main.rs": `use axum::Router;\nfn app() -> Router { Router::new() }\n`,
      },
      { "Cargo.toml": `[workspace]\nmembers = ["api"]\n\n[workspace.dependencies]\naxum = "0.8"\n` },
    ));
});
