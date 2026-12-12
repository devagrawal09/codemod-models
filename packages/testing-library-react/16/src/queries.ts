// Renders, their results, queries (through `screen`, a render result,
// `within`, or the DOM library's container-first functions) and raw DOM
// queries on a result's `container`.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, named, objectEntries, same, stringValue, unwrap } from "./ast.ts";
import { exportOf, isApi, type Import } from "./bindings.ts";
import { definitionOf, referencesOf } from "./scope.ts";

/** The query types, in Testing Library's priority order (`Role` first, `TestId` last). */
export const QUERY_TYPES = ["Role", "LabelText", "PlaceholderText", "Text", "DisplayValue", "AltText", "Title", "TestId"] as const;
export type QueryType = (typeof QUERY_TYPES)[number];

/** `getBy` throws unless exactly one matches; `getAllBy` unless at least one; `queryBy` returns null; `findBy` waits. */
export const VARIANTS = ["get", "getAll", "query", "queryAll", "find", "findAll"] as const;
export type Variant = (typeof VARIANTS)[number];

const QUERY_NAME = new RegExp(`^(${VARIANTS.join("|")})By(${QUERY_TYPES.join("|")})$`);

/** `getByRole` to `{ variant: "get", by: "Role" }`; null for anything else. */
export function parseQueryName(name: string): { variant: Variant; by: QueryType } | null {
  const m = QUERY_NAME.exec(name);
  return m ? { variant: m[1] as Variant, by: m[2] as QueryType } : null;
}

/** What a render's result is bound to. */
export interface RenderResult {
  kind: "variable" | "destructured" | "none";
  /** The variable (`const view = render(...)`). */
  nameNode: SgNode | null;
  /** The destructured properties (`const { container, getByText: get } = render(...)`). */
  properties: { name: string; localNode: SgNode }[];
}

/** One `render(...)` call of `@testing-library/react`. */
export interface RenderCall {
  node: SgNode;
  calleeNode: SgNode;
  elementNode: SgNode | null;
  optionsNode: SgNode | null;
  /** The option keys when literal (`container`, `baseElement`, `wrapper`, `hydrate`, `legacyRoot`...). */
  options: string[] | null;
  result: RenderResult;
  index: number;
}

/** One query call. */
export interface Query {
  node: SgNode;
  /** `getByRole`. */
  method: string;
  variant: Variant;
  by: QueryType;
  /** `screen.getByText`, `view.getByText` or a destructured `getByText`, `within(el).getByText`, or the DOM library's `getByText(container, ...)`. */
  source: "screen" | "render" | "within" | "container";
  /** The render the query reads (for `render`), by index. */
  render: number | null;
  /** The element `within` takes, or the container a DOM-library query takes. */
  scopeNode: SgNode | null;
  /** The text matcher, role or test id argument. */
  matcherNode: SgNode | null;
  /** Its value when it is a string literal. */
  matcher: string | null;
  /** The options object (`{ name: "Save", exact: false }`). */
  optionsNode: SgNode | null;
  /** The `name` option of a role query, when it is a string literal. */
  name: string | null;
  /** The call is awaited (as `findBy*` must be). */
  awaited: boolean;
}

/** `container.querySelector(...)` and friends on a render result's `container` or `baseElement`. */
export interface ContainerQuery {
  node: SgNode;
  /** `querySelector`, `querySelectorAll`, `getElementsByClassName`, `getElementsByTagName`. */
  method: string;
  /** `container` or `baseElement`. */
  property: "container" | "baseElement";
  selectorNode: SgNode | null;
  selector: string | null;
  render: number | null;
}

function readResult(call: SgNode): RenderResult {
  const parent = call.parent();
  if (parent?.kind() === "variable_declarator" && same(unwrap(parent.field("value")), call)) {
    const name = parent.field("name");
    if (name?.kind() === "identifier") return { kind: "variable", nameNode: name, properties: [] };
    if (name?.kind() === "object_pattern") {
      const properties: RenderResult["properties"] = [];
      for (const part of named(name)) {
        if (part.kind() === "shorthand_property_identifier_pattern") properties.push({ name: part.text(), localNode: part });
        else if (part.kind() === "pair_pattern" && part.field("value")?.kind() === "identifier")
          properties.push({ name: part.field("key")!.text(), localNode: part.field("value")! });
      }
      return { kind: "destructured", nameNode: null, properties };
    }
  }
  return { kind: "none", nameNode: null, properties: [] };
}

/** The `render` calls in `root`'s subtree. */
export function findRendersIn(root: SgNode, imports: Import[]): RenderCall[] {
  const out: RenderCall[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!isApi(callee, imports, "render")) continue;
    const args = callArgs(call);
    const entries = args[1] ? objectEntries(args[1]) : null;
    out.push({
      node: call,
      calleeNode: callee!,
      elementNode: args[0] ?? null,
      optionsNode: args[1] ?? null,
      options: entries ? entries.map((e) => e.key) : null,
      result: readResult(call),
      index: out.length,
    });
  }
  return out;
}

/** The render whose result `identifier` is (a result variable, or a destructured property), and which property. */
function resultOf(identifier: SgNode, renders: RenderCall[]): { render: RenderCall; property: string | null } | null {
  const declaration = definitionOf(identifier);
  if (!declaration) return null;
  for (const render of renders) {
    if (render.result.nameNode && same(render.result.nameNode, declaration)) return { render, property: null };
    const prop = render.result.properties.find((p) => same(p.localNode, declaration));
    if (prop) return { render, property: prop.name };
  }
  return null;
}

function isAwaited(call: SgNode): boolean {
  let n = call.parent();
  while (n?.kind() === "parenthesized_expression") n = n.parent();
  return n?.kind() === "await_expression";
}

/** The queries in `root`'s subtree. */
export function findQueriesIn(root: SgNode, imports: Import[], renders: RenderCall[]): Query[] {
  const out: Query[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const callee = unwrap(call.field("function"));
    let method: string | null = null;
    let source: Query["source"] | null = null;
    let render: number | null = null;
    let scopeNode: SgNode | null = null;
    let args = callArgs(call);
    if (callee?.kind() === "member_expression" && !callee.children().some((c) => c.kind() === "optional_chain")) {
      method = callee.field("property")?.text() ?? null;
      const object = unwrap(callee.field("object"));
      if (isApi(object, imports, "screen")) source = "screen";
      else if (object?.kind() === "call_expression" && isApi(object.field("function"), imports, "within")) {
        source = "within";
        scopeNode = callArgs(object)[0] ?? null;
      } else if (object?.kind() === "identifier") {
        const result = resultOf(object, renders);
        if (result && result.property === null) {
          source = "render";
          render = result.render.index;
        }
      }
    } else if (callee?.kind() === "identifier") {
      method = callee.text();
      const result = resultOf(callee, renders);
      if (result?.property) {
        method = result.property;
        source = "render";
        render = result.render.index;
      } else {
        const e = exportOf(callee, imports);
        if (e && parseQueryName(e.name)) {
          method = e.name;
          source = "container";
          scopeNode = args[0] ?? null;
          args = args.slice(1);
        }
      }
    }
    const parsed = method ? parseQueryName(method) : null;
    if (!parsed || !source) continue;
    const optionsNode = args[1] ?? null;
    const name = objectEntries(optionsNode)?.find((e) => e.key === "name")?.value ?? null;
    out.push({
      node: call,
      method: method!,
      variant: parsed.variant,
      by: parsed.by,
      source,
      render,
      scopeNode,
      matcherNode: args[0] ?? null,
      matcher: stringValue(args[0]),
      optionsNode,
      name: stringValue(name),
      awaited: isAwaited(call),
    });
  }
  return out;
}

const CONTAINER_METHODS = new Set(["querySelector", "querySelectorAll", "getElementsByClassName", "getElementsByTagName", "getElementById"]);

/** DOM queries on a render result's `container` or `baseElement`, through the result variable or a destructured property. */
export function findContainerQueriesIn(root: SgNode, renders: RenderCall[]): ContainerQuery[] {
  const out: ContainerQuery[] = [];
  const holders: { node: SgNode; property: "container" | "baseElement"; render: number }[] = [];
  for (const render of renders) {
    for (const prop of render.result.properties)
      if (prop.name === "container" || prop.name === "baseElement")
        for (const ref of referencesOf(prop.localNode, root)) holders.push({ node: ref, property: prop.name, render: render.index });
    if (render.result.nameNode)
      for (const ref of referencesOf(render.result.nameNode, root)) {
        const member = ref.parent();
        const prop = member?.kind() === "member_expression" && same(member.field("object"), ref) ? member.field("property")?.text() : null;
        if (prop === "container" || prop === "baseElement") holders.push({ node: member!, property: prop, render: render.index });
      }
  }
  for (const holder of holders) {
    const member = holder.node.parent();
    if (member?.kind() !== "member_expression" || !same(member.field("object"), holder.node)) continue;
    const method = member.field("property")?.text() ?? "";
    const call = member.parent();
    if (!CONTAINER_METHODS.has(method) || call?.kind() !== "call_expression" || !same(call.field("function"), member)) continue;
    const selectorNode = callArgs(call)[0] ?? null;
    out.push({ node: call, method, property: holder.property, selectorNode, selector: stringValue(selectorNode), render: holder.render });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** `within(element)` calls. */
export function findWithinIn(root: SgNode, imports: Import[]): SgNode[] {
  return root.findAll({ rule: { kind: "call_expression" } }).filter((c) => isApi(c.field("function"), imports, "within"));
}

/** `cleanup()` calls (needed only where the runner has no `afterEach` global, or with `RTL_SKIP_AUTO_CLEANUP`). */
export function findCleanupsIn(root: SgNode, imports: Import[]): SgNode[] {
  return root.findAll({ rule: { kind: "call_expression" } }).filter((c) => isApi(c.field("function"), imports, "cleanup"));
}
