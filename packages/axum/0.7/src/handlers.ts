// Handlers and extractors: the functions routes call, their parameters, and
// the types a crate makes into extractors (`impl FromRequestParts`, derives).
import type { SgNode } from "codemod/ast-grep";
import { EXTRACTORS } from "./api.ts";
import { apiOf, itemOf, resolvePath, segmentsOf, typeArguments, typeBase } from "./bindings.ts";
import { attributeParts, attributesOf, bindingName, keyOf, methodCall, unwrap } from "./syntax.ts";

/** A handler: the `async fn` or closure a route (or middleware, or fallback) calls. */
export interface Handler {
  /** The expression naming it where it is used. */
  node: SgNode;
  /** Its `fn` item or closure; null when it is out of reach (another crate, a value built at run time). */
  fnNode: SgNode | null;
  name: string | null;
  async: boolean;
  extractors: Extractor[];
  returnTypeNode: SgNode | null;
}

/** One handler parameter, as an extractor. */
export interface Extractor {
  /** The parameter. */
  node: SgNode;
  patternNode: SgNode;
  /** The parameter's type as written. */
  typeNode: SgNode;
  index: number;
  /** The last parameter: the only one that may read the body. */
  last: boolean;
  /** The plain name it binds (`mut` included), or null for a destructuring pattern. */
  binding: string | null;
  /** `Option<X>` or `Result<X, E>` around the extractor. */
  wrapper: "Option" | "Result" | null;
  /** The extractor's type: `X` in `Option<X>`, else the type. */
  extractorTypeNode: SgNode;
  /** The Axum item it is (`axum::extract::Query`), or null for a type of the crate's own or another crate. */
  api: string | null;
  /** Whether it reads the body (Axum's extractors only; null when unknown). */
  body: boolean | null;
  /** The crate's `impl FromRequestParts`/`FromRequest` for it, when it is the crate's own extractor. */
  impl: ExtractorImpl | null;
}

/** The `fn` item or closure an expression passing a handler refers to. */
export function handlerFnOf(expr: SgNode): SgNode | null {
  let e = unwrap(expr);
  for (let mc = methodCall(e); mc && (mc.name === "layer" || mc.name === "with_state" || mc.name === "into_service"); mc = methodCall(e)) e = unwrap(mc.receiver);
  if (e.is("generic_function")) e = e.field("function")!;
  if (e.is("closure_expression")) return e;
  if (e.is("identifier") || e.is("scoped_identifier")) return itemOf(e, ["function_item"]);
  return null;
}

/** The handler an expression passes (a route's, a fallback's, a middleware's). */
export function handlerOf(expr: SgNode): Handler {
  const fn = handlerFnOf(expr);
  const isClosure = fn?.is("closure_expression") ?? false;
  const body = fn?.field("body");
  return {
    node: expr,
    fnNode: fn,
    name: fn && !isClosure ? (fn.field("name")?.text() ?? null) : null,
    async: fn ? (isClosure ? (body?.is("async_block") ?? false) || /^\s*async\b/.test(fn.text()) : /\basync\b/.test(fn.children().find((c) => c.is("function_modifiers"))?.text() ?? "")) : false,
    extractors: fn ? extractorsOf(fn) : [],
    returnTypeNode: fn?.field("return_type") ?? null,
  };
}

const OPTION = ["Option", "std::option::Option", "core::option::Option"];
const RESULT = ["Result", "std::result::Result", "core::result::Result"];

function wrapperOf(type: SgNode): "Option" | "Result" | null {
  if (!type.is("generic_type")) return null;
  const path = segmentsOf(type.field("type"))?.join("::") ?? "";
  if (OPTION.includes(path)) return "Option";
  if (RESULT.includes(path)) return "Result";
  return null;
}

/** A function's or closure's parameters, as extractors. */
export function extractorsOf(fn: SgNode): Extractor[] {
  const params = (fn.field("parameters")?.children() ?? []).filter((c) => c.is("parameter") || c.is("closure_parameter"));
  return params.flatMap((param, index) => {
    const typeNode = param.field("type");
    const patternNode = param.is("parameter") ? param.field("pattern") : param.children().find((c) => c.isNamed() && !c.is("mutable_specifier"));
    if (!typeNode || !patternNode) return [];
    const wrapper = wrapperOf(typeNode);
    const extractorTypeNode = wrapper ? (typeArguments(typeNode)[0] ?? typeNode) : typeNode;
    const api = apiOf(typeBase(extractorTypeNode));
    const mutable = param.children().some((c) => c.is("mutable_specifier"));
    const name = bindingName(patternNode);
    return [
      {
        node: param,
        patternNode,
        typeNode,
        index,
        last: index === params.length - 1,
        binding: name && mutable ? `mut ${name}` : name,
        wrapper,
        extractorTypeNode,
        api,
        body: api ? (EXTRACTORS[api]?.body ?? null) : null,
        impl: api ? null : extractorImplOf(extractorTypeNode),
      },
    ];
  });
}

/** A crate's own extractor: `impl FromRequestParts<S> for T` or `impl FromRequest<S> for T`. */
export interface ExtractorImpl {
  node: SgNode;
  kind: "parts" | "request";
  /** The type it makes an extractor (`T`). */
  typeNode: SgNode;
  /** The state type argument (`S`, or a concrete state). */
  stateTypeNode: SgNode | null;
  /** `type Rejection = ...;` */
  rejectionNode: SgNode | null;
  /** `from_request_parts` or `from_request`. */
  fnNode: SgNode | null;
  /** The `#[async_trait]` attribute on the impl, and which crate it names. */
  asyncTraitNode: SgNode | null;
  asyncTraitFrom: "axum" | "async_trait" | null;
}

const TRAITS: Record<string, ExtractorImpl["kind"]> = {
  "axum::extract::FromRequestParts": "parts",
  "axum::extract::FromRequest": "request",
};

/** Which crate an attribute's `async_trait` comes from, or null when it is not one. */
export function asyncTraitOf(attr: SgNode): "axum" | "async_trait" | null {
  const parts = attributeParts(attr);
  if (!parts) return null;
  if (apiOf(parts.pathNode) === "axum::async_trait") return "axum";
  const path = resolvePath(parts.pathNode);
  return path?.join("::") === "async_trait::async_trait" ? "async_trait" : null;
}

/** `#[async_trait]` attributes on impls in a file, with the trait and the crate they name. */
export interface AsyncTraitUse {
  node: SgNode;
  from: "axum" | "async_trait";
  /** The impl or trait it is on. */
  itemNode: SgNode;
  /** The Axum trait the impl is for (`axum::extract::FromRequestParts`), or null. */
  traitApi: string | null;
}

export function findAsyncTraitUses(node: SgNode): AsyncTraitUse[] {
  return node.findAll({ rule: { any: [{ kind: "impl_item" }, { kind: "trait_item" }] } }).flatMap((item) =>
    attributesOf(item).flatMap((attr) => {
      const from = asyncTraitOf(attr);
      if (!from) return [];
      const trait = item.is("impl_item") ? item.field("trait") : null;
      return [{ node: attr, from, itemNode: item, traitApi: trait ? apiOf(typeBase(trait)) : null }];
    }),
  );
}

function implsIn(node: SgNode): ExtractorImpl[] {
  return node.getRoot().root().findAll({ rule: { kind: "impl_item", has: { field: "trait", stopBy: "neighbor", any: [{ kind: "generic_type" }, { kind: "type_identifier" }, { kind: "scoped_type_identifier" }] } } }).flatMap((item): ExtractorImpl[] => {
    const trait = item.field("trait")!;
    const kind = TRAITS[apiOf(typeBase(trait)) ?? ""];
    if (!kind) return [];
    const body = item.field("body");
    const members = body?.children() ?? [];
    const rejection = members.find((m) => m.is("type_item") && m.field("name")?.text() === "Rejection");
    const fnNode = members.find((m) => m.is("function_item") && /^from_request(_parts)?$/.test(m.field("name")?.text() ?? "")) ?? null;
    const asyncTrait = attributesOf(item).find((a) => asyncTraitOf(a));
    return [
      {
        node: item,
        kind,
        typeNode: item.field("type")!,
        stateTypeNode: typeArguments(trait)[0] ?? null,
        rejectionNode: rejection?.field("type") ?? null,
        fnNode,
        asyncTraitNode: asyncTrait ?? null,
        asyncTraitFrom: asyncTrait ? asyncTraitOf(asyncTrait) : null,
      },
    ];
  });
}

/** The crate's own extractor impls in a file. */
export function findExtractorImpls(node: SgNode): ExtractorImpl[] {
  const range = node.range();
  return implsIn(node).filter((i) => i.node.range().start.index >= range.start.index && i.node.range().end.index <= range.end.index);
}

/** The extractor impl for a type the crate declares, looked up in the type's file and the file using it. */
export function extractorImplOf(type: SgNode): ExtractorImpl | null {
  const base = typeBase(type);
  if (!base) return null;
  const name = segmentsOf(base)?.at(-1);
  if (!name) return null;
  const item = itemOf(base, ["struct_item", "enum_item", "type_item"]);
  const roots = [type.getRoot().root(), ...(item ? [item.getRoot().root()] : [])];
  for (const root of roots) {
    const found = implsIn(root).find((i) => segmentsOf(typeBase(i.typeNode))?.at(-1) === name);
    if (found) return found;
  }
  return null;
}

/** A struct deriving `FromRequestParts` or `FromRequest` (`axum::extract::FromRequestParts` with the `macros` feature). */
export interface ExtractorDerive {
  node: SgNode;
  kind: "parts" | "request";
  /** The derive's path in the `#[derive(...)]` list. */
  deriveNode: SgNode;
  /** Its fields' types (`field: Type`, or tuple fields). */
  fieldTypeNodes: SgNode[];
}

export function findExtractorDerives(node: SgNode): ExtractorDerive[] {
  return node.findAll({ rule: { any: [{ kind: "struct_item" }, { kind: "enum_item" }] } }).flatMap((item) =>
    attributesOf(item).flatMap((attr) => {
      const parts = attributeParts(attr);
      if (parts?.pathNode.text() !== "derive" || !parts.args) return [];
      return parts.args
        .findAll({ rule: { any: [{ kind: "identifier" }, { kind: "scoped_identifier" }] } })
        .filter((n) => !n.parent()?.is("scoped_identifier"))
        .flatMap((n) => {
          const kind = TRAITS[apiOf(n) ?? ""];
          if (!kind) return [];
          const body = item.field("body");
          const fieldTypeNodes = (body?.findAll({ rule: { any: [{ kind: "field_declaration" }, { kind: "ordered_field_declaration_list" }] } }) ?? []).flatMap((f) =>
            f.is("field_declaration") ? [f.field("type")!] : f.children().filter((c) => c.isNamed() && !c.is("visibility_modifier") && !c.is("attribute_item")),
          );
          return [{ node: item, kind, deriveNode: n, fieldTypeNodes }];
        });
    }),
  );
}

/** Handlers in a file: every function or closure passed to a route, fallback or method router. */
export function uniqueHandlers(handlers: Handler[]): Handler[] {
  const seen = new Map<string, Handler>();
  for (const h of handlers) seen.set(h.fnNode ? keyOf(h.fnNode) : keyOf(h.node), h);
  return [...seen.values()];
}
