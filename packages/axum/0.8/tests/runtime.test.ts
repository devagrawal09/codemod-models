import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

describe("middleware", () => {
  test("from_fn and from_fn_with_state calls are read with their function and state", async () => {
    const out = await inStep(
      () => axum().findMiddleware(parseFile("src/main.rs").root()).map((m) => [m.api, m.stateNode?.text() ?? null, m.handler?.name, m.handler?.extractors.map((e) => e.api)]),
      project({
        "src/main.rs": `use axum::{extract::{Request, State}, middleware::{self, Next}, response::Response, Router};
fn app(state: App) -> Router {
    Router::new()
        .layer(middleware::from_fn(log))
        .layer(axum::middleware::from_fn_with_state(state.clone(), auth))
}
async fn log(req: Request, next: Next) -> Response { next.run(req).await }
async fn auth(State(s): State<App>, req: Request, next: Next) -> Response { next.run(req).await }`,
      }),
    );
    assert.deepEqual(out, [
      ["axum::middleware::from_fn", null, "log", ["axum::extract::Request", "axum::middleware::Next"]],
      ["axum::middleware::from_fn_with_state", "state.clone()", "auth", ["axum::extract::State", "axum::extract::Request", "axum::middleware::Next"]],
    ]);
  });

  test("from_extractor takes its extractor type from the turbofish", async () => {
    const out = await inStep(
      () => axum().findMiddleware(parseFile("src/main.rs").root()).map((m) => [m.kind, m.extractorTypeNode?.text()]),
      project({ "src/main.rs": `use axum::middleware::from_extractor;\nfn l() { let l = from_extractor::<RequireAuth>(); }` }),
    );
    assert.deepEqual(out, [["extractor", "RequireAuth"]]);
  });
});

describe("serve", () => {
  test("axum::serve is read with its listener, app and what is chained on it", async () => {
    const out = await inStep(
      () => axum().findServes(parseFile("src/main.rs").root()).map((s) => [s.listenerNode.text(), s.appNode.text(), s.makeServiceNode !== null, s.gracefulNode !== null]),
      project({
        "src/main.rs": `#[tokio::main]
async fn main() {
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap();
    axum::serve(listener, app.into_make_service()).with_graceful_shutdown(shutdown()).await.unwrap();
}`,
      }),
    );
    assert.deepEqual(out, [["listener", "app.into_make_service()", true, true]]);
  });

  test("tap_io calls are found where ListenerExt is imported", async () => {
    const out = await inStep(
      () => axum().findTapIos(parseFile("src/main.rs").root()).map((t) => [t.listenerNode.text(), t.callbackNode.kind()]),
      project({
        "src/main.rs": `use axum::serve::ListenerExt;
async fn main() {
    let listener = tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap().tap_io(|tcp| {
        let _ = tcp.set_nodelay(true);
    });
}`,
      }),
    );
    assert.deepEqual(out, [['tokio::net::TcpListener::bind("0.0.0.0:3000").await.unwrap()', "closure_expression"]]);
  });
});

describe("websockets", () => {
  const SOURCE = `use axum::{extract::ws::{CloseFrame, Message, WebSocket, WebSocketUpgrade}, response::Response};
async fn handler(ws: WebSocketUpgrade) -> Response {
    ws.on_upgrade(|socket| async move { echo(socket).await })
}
async fn echo(mut socket: WebSocket) {
    while let Some(Ok(msg)) = socket.recv().await {
        match msg {
            Message::Text(t) => { socket.send(Message::Text(t)).await.ok(); }
            Message::Close(_) => break,
            _ => {}
        }
    }
    socket.send(Message::Close(Some(CloseFrame { code: 1000, reason: "bye".into() }))).await.ok();
}`;

  test("upgrades and sockets are found", async () => {
    const out = await inStep(() => {
      const root = parseFile("src/main.rs").root();
      const { findUpgrades, findSockets } = axum();
      return [findUpgrades(root).length, findSockets(root).map((s) => [s.name, s.mutable])];
    }, project({ "src/main.rs": SOURCE }));
    assert.deepEqual(out, [1, [["socket", true], ["socket", false]]]);
  });

  test("messages are found built and matched, and close frames with their fields", async () => {
    const out = await inStep(() => {
      const root = parseFile("src/main.rs").root();
      const { findMessageUses, findCloseFrames } = axum();
      return [findMessageUses(root).map((m) => `${m.role} ${m.variant} ${m.payloadNode?.text() ?? ""}`), findCloseFrames(root).map((f) => [f.codeNode?.text(), f.reasonNode?.text()])];
    }, project({ "src/main.rs": SOURCE }));
    assert.deepEqual(out, [
      ["match Text t", "build Text t", "match Close ", "build Close Some(CloseFrame { code: 1000, reason: \"bye\".into() })"],
      [["1000", '"bye".into()']],
    ]);
  });
});
