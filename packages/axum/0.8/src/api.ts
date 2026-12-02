// Axum 0.8's public items the model reads, each under its canonical path
// with the other paths that reach it. Axum re-exports `http` (as
// `axum::http`) and parts of `axum-core` and `axum-macros`; `axum-extra`
// (0.10 alongside 0.8) is read too.

const METHODS = ["get", "post", "put", "delete", "patch", "head", "options", "trace", "connect"] as const;

/** HTTP methods a method router can take, lower case. */
export const HTTP_METHODS: readonly string[] = METHODS;

const ITEMS: Record<string, string[]> = {
  "axum::Router": ["axum::routing::Router"],
  "axum::routing::MethodRouter": ["axum::routing::method_routing::MethodRouter"],
  "axum::routing::MethodFilter": ["axum::routing::method_routing::MethodFilter"],
  "axum::routing::any": ["axum::routing::method_routing::any"],
  "axum::routing::any_service": ["axum::routing::method_routing::any_service"],
  "axum::routing::on": ["axum::routing::method_routing::on"],
  "axum::routing::on_service": ["axum::routing::method_routing::on_service"],
  ...Object.fromEntries(
    METHODS.flatMap((m) => [
      [`axum::routing::${m}`, [`axum::routing::method_routing::${m}`]],
      [`axum::routing::${m}_service`, [`axum::routing::method_routing::${m}_service`]],
    ]),
  ),

  "axum::handler::Handler": [],
  "axum::handler::HandlerWithoutStateExt": [],

  "axum::extract::Path": ["axum::extract::path::Path"],
  "axum::extract::RawPathParams": ["axum::extract::path::RawPathParams"],
  "axum::extract::Query": [],
  "axum::extract::State": [],
  "axum::Json": ["axum::extract::Json", "axum::response::Json"],
  "axum::Form": ["axum::extract::Form", "axum::response::Form"],
  "axum::Extension": ["axum::extract::Extension", "axum::response::Extension"],
  "axum::extract::ConnectInfo": ["axum::extract::connect_info::ConnectInfo"],
  "axum::extract::MatchedPath": [],
  "axum::extract::NestedPath": [],
  "axum::extract::OriginalUri": [],
  "axum::extract::RawQuery": [],
  "axum::extract::RawForm": [],
  "axum::extract::Multipart": ["axum::extract::multipart::Multipart"],
  "axum::extract::Request": ["axum_core::extract::Request"],
  "axum::extract::DefaultBodyLimit": ["axum_core::extract::DefaultBodyLimit"],
  "axum::extract::FromRequest": ["axum_core::extract::FromRequest"],
  "axum::extract::FromRequestParts": ["axum_core::extract::FromRequestParts"],
  "axum::extract::FromRef": ["axum_core::extract::FromRef"],
  "axum::extract::OptionalFromRequest": ["axum_core::extract::OptionalFromRequest"],
  "axum::extract::OptionalFromRequestParts": ["axum_core::extract::OptionalFromRequestParts"],
  "axum::extract::WebSocketUpgrade": ["axum::extract::ws::WebSocketUpgrade"],
  "axum::extract::ws::WebSocket": [],
  "axum::extract::ws::Message": [],
  "axum::extract::ws::CloseFrame": [],
  "axum::extract::ws::close_code": [],
  "axum::extract::ws::Utf8Bytes": [],
  "axum::body::Body": ["axum_core::body::Body"],
  "axum::body::Bytes": [],

  "axum::response::IntoResponse": ["axum_core::response::IntoResponse"],
  "axum::response::IntoResponseParts": ["axum_core::response::IntoResponseParts"],
  "axum::response::Response": ["axum_core::response::Response"],
  "axum::response::Html": [],
  "axum::response::Redirect": ["axum::response::redirect::Redirect"],
  "axum::response::Sse": ["axum::response::sse::Sse"],
  "axum::response::sse::Event": [],
  "axum::response::sse::KeepAlive": [],
  "axum::response::ErrorResponse": ["axum_core::response::ErrorResponse"],
  "axum::response::Result": ["axum_core::response::Result"],
  "axum::response::AppendHeaders": ["axum_core::response::AppendHeaders"],
  "axum::response::NoContent": [],

  "axum::middleware::from_fn": [],
  "axum::middleware::from_fn_with_state": [],
  "axum::middleware::from_extractor": [],
  "axum::middleware::from_extractor_with_state": [],
  "axum::middleware::map_request": [],
  "axum::middleware::map_request_with_state": [],
  "axum::middleware::map_response": [],
  "axum::middleware::map_response_with_state": [],
  "axum::middleware::Next": [],
  "axum::error_handling::HandleErrorLayer": [],
  "axum::error_handling::HandleError": [],

  "axum::serve": ["axum::serve::serve"],
  "axum::serve::Serve": [],
  "axum::serve::WithGracefulShutdown": [],
  "axum::serve::Listener": [],
  "axum::serve::ListenerExt": [],

  "axum::debug_handler": ["axum_macros::debug_handler"],
  "axum::debug_middleware": ["axum_macros::debug_middleware"],

  "axum::http::StatusCode": ["http::StatusCode"],
  "axum::http::HeaderMap": ["http::HeaderMap"],
  "axum::http::Method": ["http::Method"],
  "axum::http::Uri": ["http::Uri"],
  "axum::http::Version": ["http::Version"],
  "axum::http::request::Parts": ["http::request::Parts"],
  "axum::http::Request": ["http::Request"],

  "axum_extra::TypedHeader": ["axum_extra::typed_header::TypedHeader"],
  "axum_extra::routing::TypedPath": [],
  "axum_extra::extract::CookieJar": ["axum_extra::extract::cookie::CookieJar"],
  "axum_extra::extract::PrivateCookieJar": ["axum_extra::extract::cookie::PrivateCookieJar"],
  "axum_extra::extract::SignedCookieJar": ["axum_extra::extract::cookie::SignedCookieJar"],
  "axum_extra::extract::Query": [],
  "axum_extra::extract::OptionalQuery": [],
  "axum_extra::extract::OptionalPath": [],
  "axum_extra::extract::Form": [],
  "axum_extra::extract::Multipart": ["axum_extra::extract::multipart::Multipart"],
  "axum_extra::extract::WithRejection": [],
  "axum_extra::extract::Cached": [],
  "axum_extra::extract::Host": ["axum_extra::extract::host::Host"],
};

/** Path text → canonical path. */
const CANONICAL = new Map<string, string>();
for (const [canonical, others] of Object.entries(ITEMS)) {
  CANONICAL.set(canonical, canonical);
  for (const other of others) CANONICAL.set(other, canonical);
}

/** The crates this model reads (their names as code writes them). */
export const CRATES = ["axum", "axum_core", "axum_extra", "axum_macros", "http"] as const;

/** The canonical path of an Axum item at `path` (`["axum", "routing", "get"]`), or null. */
export function canonicalOf(path: readonly string[]): string | null {
  return CANONICAL.get(path.join("::")) ?? null;
}

/** Whether `prefix` names a module some known item lives under (for glob imports). */
export function isModule(prefix: readonly string[]): boolean {
  const text = `${prefix.join("::")}::`;
  for (const path of CANONICAL.keys()) if (path.startsWith(text)) return true;
  return false;
}

/**
 * Extractors Axum 0.8 implements, with what they take from the request.
 * `body`: it reads the body, so it goes last. `optional`: `Option<X>` of it
 * is an extractor too (it implements `OptionalFromRequestParts` or
 * `OptionalFromRequest`); for the others `Option<X>` doesn't compile.
 */
export const EXTRACTORS: Record<string, { body: boolean; optional?: true }> = {
  "axum::extract::Path": { body: false, optional: true },
  "axum::extract::RawPathParams": { body: false },
  "axum::extract::Query": { body: false },
  "axum::extract::State": { body: false },
  "axum::Extension": { body: false, optional: true },
  "axum::extract::ConnectInfo": { body: false },
  "axum::extract::MatchedPath": { body: false, optional: true },
  "axum::extract::NestedPath": { body: false },
  "axum::extract::OriginalUri": { body: false },
  "axum::extract::RawQuery": { body: false },
  "axum::extract::WebSocketUpgrade": { body: false },
  "axum::http::HeaderMap": { body: false },
  "axum::http::Method": { body: false },
  "axum::http::Uri": { body: false },
  "axum::http::Version": { body: false },
  "axum::http::request::Parts": { body: false },
  "axum_extra::TypedHeader": { body: false, optional: true },
  "axum_extra::extract::Host": { body: false, optional: true },
  "axum_extra::extract::CookieJar": { body: false },
  "axum_extra::extract::PrivateCookieJar": { body: false },
  "axum_extra::extract::SignedCookieJar": { body: false },
  "axum_extra::extract::Query": { body: false },
  "axum_extra::extract::OptionalQuery": { body: false },
  "axum_extra::extract::OptionalPath": { body: false },
  "axum::Json": { body: true, optional: true },
  "axum::Form": { body: true },
  "axum::extract::RawForm": { body: true },
  "axum::extract::Multipart": { body: true, optional: true },
  "axum::extract::Request": { body: true },
  "axum::http::Request": { body: true },
  "axum::body::Body": { body: true },
  "axum::body::Bytes": { body: true },
  "axum_extra::extract::Form": { body: true },
  "axum_extra::extract::Multipart": { body: true },
};

/** Middleware constructors and whether they take a state first. */
export const MIDDLEWARE: Record<string, { state: boolean; kind: "fn" | "extractor" | "map_request" | "map_response" }> = {
  "axum::middleware::from_fn": { state: false, kind: "fn" },
  "axum::middleware::from_fn_with_state": { state: true, kind: "fn" },
  "axum::middleware::from_extractor": { state: false, kind: "extractor" },
  "axum::middleware::from_extractor_with_state": { state: true, kind: "extractor" },
  "axum::middleware::map_request": { state: false, kind: "map_request" },
  "axum::middleware::map_request_with_state": { state: true, kind: "map_request" },
  "axum::middleware::map_response": { state: false, kind: "map_response" },
  "axum::middleware::map_response_with_state": { state: true, kind: "map_response" },
};
