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

const HEAD = `use axum::{extract::{Path, Query, State}, routing::get, Json, Router};\nfn app() -> Router { Router::new().route("/u/{id}", get(show)) }\n`;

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
    }, project({ "src/main.rs": `use axum::{extract::Path, routing::get, Router};\nfn app() -> Router { Router::new().route("/{id}", get(|Path(id): Path<u32>| async move { id.to_string() })) }` }));
    assert.deepEqual(out, ["closure_expression", true, ["axum::extract::Path"]]);
  });

  test("a handler with .layer() or .with_state() on it is still its function", async () => {
    const out = await inStep(() => {
      const { findRoutes, handlerOf } = axum();
      return handlerOf(findRoutes(parseFile("src/main.rs").root())[0].handlerNodes[0]).name;
    }, project({ "src/main.rs": `use axum::{routing::get, Router};\nfn app() -> Router { Router::new().route("/", get(show.layer(CompressionLayer::new()))) }\nasync fn show() {}` }));
    assert.equal(out, "show");
  });

  test("Option<X> is allowed only for extractors with an Optional impl", async () => {
    const out = await inStep(() => {
      const { findRoutes, handlerOf } = axum();
      const [route] = findRoutes(parseFile("src/main.rs").root());
      return handlerOf(route.handlerNodes[0]).extractors.map((e) => [e.extractorTypeNode.text(), e.optional]);
    }, project({
      "src/main.rs": `use axum::{extract::{FromRequestParts, OptionalFromRequestParts, Path, Query}, http::request::Parts, routing::get, Router};
fn app() -> Router { Router::new().route("/", get(show)) }
struct User;
impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = StatusCode;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> { todo!() }
}
impl<S: Send + Sync> OptionalFromRequestParts<S> for User {
    type Rejection = StatusCode;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Option<Self>, Self::Rejection> { todo!() }
}
struct Admin;
impl<S: Send + Sync> FromRequestParts<S> for Admin {
    type Rejection = StatusCode;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> { todo!() }
}
async fn show(p: Option<Path<u32>>, q: Option<Query<P>>, u: Option<User>, a: Admin, x: Option<other::Thing>) {}`,
    }));
    assert.deepEqual(out, [["Path<u32>", true], ["Query<P>", false], ["User", true], ["Admin", false], ["other::Thing", null]]);
  });
});

describe("extractor impls", () => {
  const SOURCE = `use axum::{extract::{FromRequest, FromRequestParts, OptionalFromRequestParts, Request}, http::request::Parts};
struct User;
impl<S: Send + Sync> FromRequestParts<S> for User {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, Self::Rejection> { todo!() }
}
impl<S: Send + Sync> OptionalFromRequestParts<S> for User {
    type Rejection = Error;
    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Option<Self>, Self::Rejection> { todo!() }
}
struct Body;
impl FromRequest<AppState> for Body {
    type Rejection = Error;
    async fn from_request(req: Request, state: &AppState) -> Result<Self, Self::Rejection> { todo!() }
}
impl Display for User {}`;

  test("impls of the extractor traits and their Optional forms are found with their parts", async () => {
    const out = await inStep(
      () => axum().findExtractorImpls(parseFile("src/lib.rs").root()).map((i) => [i.kind, i.optional, i.typeNode.text(), i.stateTypeNode?.text(), i.rejectionNode?.text(), i.fnNode?.field("name")?.text()]),
      project({ "src/lib.rs": SOURCE }),
    );
    assert.deepEqual(out, [
      ["parts", false, "User", "S", "Error", "from_request_parts"],
      ["parts", true, "User", "S", "Error", "from_request_parts"],
      ["request", false, "Body", "AppState", "Error", "from_request"],
    ]);
  });

  test("derives of FromRequestParts are found with their field types", async () => {
    const out = await inStep(
      () => axum().findExtractorDerives(parseFile("src/lib.rs").root()).map((d) => [d.kind, d.node.field("name")?.text(), d.fieldTypeNodes.map((t) => t.text())]),
      project({ "src/lib.rs": `use axum::extract::{FromRequestParts, Query, State};\n#[derive(FromRequestParts)]\nstruct Ctx { state: State<App>, q: Query<P> }\n#[derive(Debug)]\nstruct Other;` }),
    );
    assert.deepEqual(out, [["parts", "Ctx", ["State<App>", "Query<P>"]]]);
  });
});
