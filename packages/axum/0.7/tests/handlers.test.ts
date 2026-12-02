import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

/** The extractors of the handler of the first route in `src/main.rs`, as `[binding, wrapper, api, body, last]`. */
async function extractors(body: string) {
  return inStep(() => {
    const { findRoutes, handlerOf } = axum();
    const [route] = findRoutes(parseFile("src/main.rs").root());
    return handlerOf(route.handlerNodes[0]).extractors.map((e) => [e.binding, e.wrapper, e.api, e.body, e.last]);
  }, project({ "src/main.rs": body }));
}

const HEAD = `use axum::{extract::{Path, Query, State}, routing::get, Json, Router};\nfn app() -> Router { Router::new().route("/u/:id", get(show)) }\n`;

describe("handlers", () => {
  test("each parameter is an extractor with the Axum item it is", async () => {
    const out = await extractors(`${HEAD}async fn show(State(db): State<Db>, Path(id): Path<u32>, Json(body): Json<In>) -> String { todo!() }`);
    assert.deepEqual(out, [
      [null, null, "axum::extract::State", false, false],
      [null, null, "axum::extract::Path", false, false],
      [null, null, "axum::Json", true, true],
    ]);
  });

  test("Option and Result around an extractor are its wrapper", async () => {
    const out = await extractors(`${HEAD}async fn show(q: Option<Query<P>>, mut j: Result<Json<In>, JsonRejection>) {}`);
    assert.deepEqual(out, [
      ["q", "Option", "axum::extract::Query", false, false],
      ["mut j", "Result", "axum::Json", true, true],
    ]);
  });

  test("a handler's name, async and return type are read", async () => {
    const out = await inStep(() => {
      const { findRoutes, handlerOf } = axum();
      const h = handlerOf(findRoutes(parseFile("src/main.rs").root())[0].handlerNodes[0]);
      return [h.name, h.async, h.returnTypeNode?.text()];
    }, project({ "src/main.rs": `${HEAD}async fn show() -> impl IntoResponse { "x" }` }));
    assert.deepEqual(out, ["show", true, "impl IntoResponse"]);
  });

  test("a closure handler is its own function", async () => {
    const out = await inStep(() => {
      const { findRoutes, handlerOf } = axum();
      const h = handlerOf(findRoutes(parseFile("src/main.rs").root())[0].handlerNodes[0]);
      return [h.fnNode?.kind(), h.async, h.extractors.map((e) => e.api)];
    }, project({ "src/main.rs": `use axum::{extract::Path, routing::get, Router};\nfn app() -> Router { Router::new().route("/:id", get(|Path(id): Path<u32>| async move { id.to_string() })) }` }));
    assert.deepEqual(out, ["closure_expression", true, ["axum::extract::Path"]]);
  });

  test("a handler with .layer() or .with_state() on it is still its function", async () => {
    const out = await inStep(() => {
      const { findRoutes, handlerOf } = axum();
      return handlerOf(findRoutes(parseFile("src/main.rs").root())[0].handlerNodes[0]).name;
    }, project({ "src/main.rs": `use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/", get(show.layer(CompressionLayer::new()))) }\nasync fn show() {}` }));
    assert.equal(out, "show");
  });

  test("a parameter of the crate's own extractor type links to its impl", async () => {
    const out = await extractors(`use axum::{async_trait, extract::FromRequestParts, http::request::Parts, routing::get, Router};
fn app() -> Router { Router::new().route("/", get(show)) }
struct User;
#[async_trait]
impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = StatusCode;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> { todo!() }
}
async fn show(user: Option<User>) {}`);
    assert.deepEqual(out, [["user", "Option", null, null, true]]);
  });
});

describe("extractor impls", () => {
  const SOURCE = `use axum::{extract::{FromRequest, FromRequestParts, Request}, http::request::Parts};
use async_trait::async_trait;
struct User;
#[async_trait]
impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> { todo!() }
}
struct Body;
#[axum::async_trait]
impl FromRequest<AppState> for Body {
    type Rejection = Error;
    async fn from_request(req: Request, state: &AppState) -> Result<Self, Self::Rejection> { todo!() }
}
impl Display for User {}`;

  test("impls of FromRequestParts and FromRequest are found with their parts", async () => {
    const out = await inStep(
      () => axum().findExtractorImpls(parseFile("src/lib.rs").root()).map((i) => [i.kind, i.typeNode.text(), i.stateTypeNode?.text(), i.rejectionNode?.text(), i.fnNode?.field("name")?.text(), i.asyncTraitFrom]),
      project({ "src/lib.rs": SOURCE }),
    );
    assert.deepEqual(out, [
      ["parts", "User", "S", "Error", "from_request_parts", "async_trait"],
      ["request", "Body", "AppState", "Error", "from_request", "axum"],
    ]);
  });

  test("async_trait uses name the trait their impl is for", async () => {
    const out = await inStep(
      () => axum().findAsyncTraitUses(parseFile("src/lib.rs").root()).map((u) => [u.from, u.traitApi]),
      project({ "src/lib.rs": `${SOURCE}\n#[async_trait]\nimpl Store for Db {}` }),
    );
    assert.deepEqual(out, [
      ["async_trait", "axum::extract::FromRequestParts"],
      ["axum", "axum::extract::FromRequest"],
      ["async_trait", null],
    ]);
  });

  test("derives of FromRequestParts are found with their field types", async () => {
    const out = await inStep(
      () => axum().findExtractorDerives(parseFile("src/lib.rs").root()).map((d) => [d.kind, d.node.field("name")?.text(), d.fieldTypeNodes.map((t) => t.text())]),
      project({ "src/lib.rs": `use axum::extract::{FromRequestParts, Query, State};\n#[derive(FromRequestParts)]\nstruct Ctx { state: State<App>, q: Option<Query<P>> }\n#[derive(Debug)]\nstruct Other;` }),
    );
    assert.deepEqual(out, [["parts", "Ctx", ["State<App>", "Option<Query<P>>"]]]);
  });
});
