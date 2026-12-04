// ORM queries (session.query(...)), statement execution, loader options, events.
import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf, calleeOf } from "./bindings.ts";
import { findStatements, type StatementKind } from "./core.ts";
import { holdsOf, type Holds } from "./engines.ts";
import { modelOf } from "./models.ts";
import { argsOf, callOf, decoratorsOf, methodName, nextInChain, receiverOf, stringValue, unwrap } from "./syntax.ts";

export const QUERY_TERMINALS = new Set([
  "all", "first", "one", "one_or_none", "scalar", "count", "get", "delete", "update", "exists", "subquery", "cte",
  "as_scalar", "scalar_subquery", "label", "values", "value", "instances", "merge_result", "__iter__",
]);

export const QUERY_CHAIN = new Set([
  "filter", "filter_by", "join", "outerjoin", "options", "order_by", "group_by", "having", "limit", "offset",
  "distinct", "select_from", "with_entities", "add_columns", "add_entity", "yield_per", "populate_existing",
  "with_for_update", "execution_options", "params", "union", "union_all", "except_", "except_all", "intersect",
  "intersect_all", "slice", "correlate", "enable_eagerloads", "reset_joinpoint", "with_parent", "with_polymorphic",
  "autoflush", "from_self", "select_entity_from", "with_labels", "with_hint", "prefix_with", "suffix_with",
  "where", "join_from", "outerjoin_from", "with_session", "enable_assertions", "with_transformation",
]);

export interface Query {
  /** The outermost call of the chain (`session.query(User).filter(...).all()`), or the `.query(...)` call alone. */
  node: SgNode;
  /** The `session.query(...)` call. */
  queryNode: SgNode;
  /** The session expression. */
  sessionNode: SgNode;
  /** What is queried: `User`, `User.id`, `func.count(User.id)`. */
  entityNodes: SgNode[];
  /** The methods chained on it, in order: `filter`, `join`, `all`... */
  chain: { method: string; node: SgNode; args: SgNode[] }[];
  /** The method that runs it (`all`, `first`, `get`, `count`...), or null when the query is kept or passed on. */
  terminal: string | null;
}

/**
 * Whether a `.query(...)` call is a Session's: the receiver holds a session
 * (an annotation, a session factory, `Session(...)`), or what it queries is a
 * mapped class, a mapped attribute or a SQLAlchemy function.
 */
export function isSessionQuery(call: SgNode): boolean {
  if (methodName(call) !== "query") return false;
  const receiver = receiverOf(call)!;
  const held = holdsOf(receiver);
  if (held === "session") return true;
  if (held !== null) return false;
  const first = argsOf(call).positional[0];
  if (!first) return false;
  return isEntity(first);
}

/** A mapped class, `Model.attr`, or a SQLAlchemy expression (`func.count(...)`, `literal(...)`). */
export function isEntity(expr: SgNode): boolean {
  const e = unwrap(expr);
  if (e.is("call")) return !!calleeOf(e) || (!!e.field("function") && e.field("function")!.is("attribute") && isEntity(e.field("function")!.field("object")!));
  if (e.is("attribute")) {
    if (apiOf(e)) return true;
    const object = e.field("object")!;
    return modelOf(object) !== null || isEntity(object);
  }
  if (e.is("identifier")) return modelOf(e) !== null;
  return false;
}

/** `session.query(...)` chains in `node`'s subtree. */
export function findQueries(node: SgNode): Query[] {
  const out: Query[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    if (methodName(call) !== "query" || !isSessionQuery(call)) continue;
    out.push(queryFrom(call));
  }
  return out;
}

/** The chain a `.query(...)` call starts. */
export function queryFrom(call: SgNode): Query {
  const chain: Query["chain"] = [];
  let outer = call;
  let terminal: string | null = null;
  for (let next = nextInChain(call); next; next = nextInChain(next.call)) {
    if (!QUERY_CHAIN.has(next.method) && !QUERY_TERMINALS.has(next.method)) break;
    chain.push({ method: next.method, node: next.call, args: argsOf(next.call).positional });
    outer = next.call;
    if (QUERY_TERMINALS.has(next.method)) {
      terminal = next.method;
      break;
    }
  }
  return { node: outer, queryNode: call, sessionNode: receiverOf(call)!, entityNodes: argsOf(call).positional, chain, terminal };
}

export type ExecutedKind = StatementKind | "string" | "other";

export interface Execution {
  /** The `.execute(...)` (or `.scalar(...)`, `.scalars(...)`, `.exec_driver_sql(...)`) call. */
  node: SgNode;
  method: string;
  /** What it is called on. */
  receiverNode: SgNode;
  /** `engine` (implicit execution), `connection`, `session`, or `statement` (`select(...).execute()`, bound execution). */
  receiver: "engine" | "connection" | "session" | "statement";
  /** The statement argument, or null for bound execution. */
  statementNode: SgNode | null;
  /** What the statement is: a plain SQL `string`, `text(...)`, `select`, `insert`... or `other`. */
  statement: ExecutedKind;
  /** How parameters are passed: none, one dict (or a name), a list of dicts, several dicts (1.x), or keyword arguments (1.x). */
  params: "none" | "dict" | "list" | "multiple" | "kwargs";
  /** The parameter arguments as written. */
  paramNodes: SgNode[];
  /** For `"kwargs"`, the `keyword_argument` nodes. */
  kwargNodes: SgNode[];
}

const EXECUTE_METHODS = new Set(["execute", "scalar", "scalars", "exec_driver_sql"]);
const SESSION_EXECUTE_KEYWORDS = new Set(["params", "execution_options", "bind_arguments", "mapper", "bind"]);
const CONNECTION_EXECUTE_KEYWORDS = new Set(["execution_options"]);

/** What an expression passed to `execute()` is. */
export function executedKind(expr: SgNode | null): ExecutedKind {
  if (!expr) return "other";
  const e = unwrap(expr);
  if (e.is("string") || e.is("concatenated_string")) return "string";
  if (e.is("call") || e.is("attribute")) {
    let base = e;
    while (base.is("call") && base.field("function")?.is("attribute")) {
      const object = base.field("function")!.field("object")!;
      if (!object.is("call")) break;
      base = object;
    }
    const st = findStatements(base.parent() ?? base).find((s) => s.node.id() === base.id());
    if (st) return st.kind;
  }
  if (e.is("identifier")) {
    let defs;
    try { defs = symbols("python").definition.get(e); } catch { defs = undefined; }
    const declared = defs?.[0]?.nameNode ?? defs?.[0]?.node;
    const parent = declared?.parent();
    if (parent?.is("assignment") && parent.field("left")?.id() === declared!.id() && parent.field("right")) {
      const right = unwrap(parent.field("right")!);
      if (right.id() !== e.id()) return executedKind(right);
    }
  }
  return "other";
}

/** Statement executions in `node`'s subtree: on engines, connections, sessions, and bound statements. */
export function findExecutions(node: SgNode): Execution[] {
  const out: Execution[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const method = methodName(call);
    if (!method || !EXECUTE_METHODS.has(method)) continue;
    const receiverNode = receiverOf(call)!;
    if (apiOf(call.field("function")!)) continue;
    const held: Holds | null = holdsOf(receiverNode);
    const args = argsOf(call);
    let receiver: Execution["receiver"] | null = null;
    if (held === "engine" || held === "connection" || held === "session") receiver = held;
    else if (held === null && (method === "execute" || method === "scalar") && args.positional.length === 0 && executedKind(receiverNode) !== "other") receiver = "statement";
    if (!receiver) continue;
    const statementNode = receiver === "statement" ? null : args.positional[0] ?? args.keywords.get("statement") ?? args.keywords.get("object_") ?? null;
    const paramNodes = receiver === "statement" ? args.positional : args.positional.slice(1);
    const allowed = receiver === "session" ? SESSION_EXECUTE_KEYWORDS : CONNECTION_EXECUTE_KEYWORDS;
    const kwargNodes = [...args.keywordNodes].filter(([k]) => !allowed.has(k) && k !== "statement" && k !== "object_").map(([, n]) => n);
    const sessionParams = receiver === "session" ? args.keywords.get("params") : undefined;
    let params: Execution["params"] = "none";
    if (sessionParams) params = unwrap(sessionParams).is("list") ? "list" : "dict";
    else if (paramNodes.length > 1) params = "multiple";
    else if (paramNodes.length === 1) params = unwrap(paramNodes[0]!).is("list") ? "list" : "dict";
    else if (kwargNodes.length) params = "kwargs";
    out.push({
      node: call,
      method,
      receiverNode,
      receiver,
      statementNode,
      statement: receiver === "statement" ? executedKind(receiverNode) : executedKind(statementNode),
      params,
      paramNodes: sessionParams ? [sessionParams] : paramNodes,
      kwargNodes,
    });
  }
  return out;
}

export const LOADER_OPTIONS = [
  "joinedload", "selectinload", "subqueryload", "lazyload", "noload", "raiseload", "immediateload", "defaultload",
  "contains_eager", "defer", "undefer", "undefer_group", "load_only", "selectin_polymorphic", "with_expression",
  "joinedload_all", "subqueryload_all", "selectinload_all", "defaultload_all", "eagerload",
] as const;

export interface LoaderOption {
  /** The option call: `joinedload(...)`, or `.joinedload(...)` chained on another option or a `Load`. */
  node: SgNode;
  /** `joinedload`, `selectinload`... */
  api: string;
  /** Its arguments, in order. */
  pathNodes: SgNode[];
  /** Each argument's string path when every one is a string (`"addresses"`, `"addresses.email"`), else null. */
  stringPaths: string[] | null;
  /** The option it is chained on (`joinedload(User.a).joinedload("b")` → the first call), or null. */
  parentNode: SgNode | null;
}

/** Loader options in `node`'s subtree, as functions and as methods chained on options or `Load(...)`. */
export function findLoaderOptions(node: SgNode): LoaderOption[] {
  const out: LoaderOption[] = [];
  const names = new Set<string>(LOADER_OPTIONS);
  /** Whether a call is a loader option or `Load(...)`, so options chained on it are options. */
  const isOptionChain = (c: SgNode): boolean => {
    const api = calleeOf(c);
    if (api) return names.has(api.name) || api.name === "Load";
    const method = methodName(c);
    const receiver = receiverOf(c);
    return !!method && names.has(method) && !!receiver && unwrap(receiver).is("call") && isOptionChain(unwrap(receiver));
  };
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = calleeOf(call);
    let parentNode: SgNode | null = null;
    let name: string | null = null;
    if (api && names.has(api.name) && api.module.startsWith("sqlalchemy.orm")) name = api.name;
    else if (api && names.has(api.name) && api.module === "sqlalchemy") name = api.name;
    else if (!api) {
      const method = methodName(call);
      const receiver = receiverOf(call);
      if (method && names.has(method) && receiver) {
        const r = unwrap(receiver);
        if (r.is("call") && isOptionChain(r)) {
          name = method;
          parentNode = r;
        }
      }
    }
    if (!name) continue;
    const args = argsOf(call).positional;
    const strings = args.map((a) => stringValue(a));
    out.push({
      node: call,
      api: name,
      pathNodes: args,
      stringPaths: args.length && strings.every((s) => s !== null) ? (strings as string[]) : null,
      parentNode,
    });
  }
  return out;
}

export interface EventListener {
  /** `event.listen(...)` call, or the decorated function for `@event.listens_for(...)`. */
  node: SgNode;
  form: "listen" | "listens_for";
  targetNode: SgNode | null;
  event: string | null;
  /** The listener function (or its name for `listen`). */
  fnNode: SgNode | null;
}

/** `event.listen(target, "name", fn)` and `@event.listens_for(target, "name")` in `node`'s subtree. */
export function findEvents(node: SgNode): EventListener[] {
  const out: EventListener[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = calleeOf(call);
    if (!api || (api.name !== "listen" && api.name !== "listens_for") || !api.module.startsWith("sqlalchemy.event")) {
      if (!api || api.path !== "sqlalchemy.event.listen" && api.path !== "sqlalchemy.event.listens_for") continue;
    }
    const args = argsOf(call).positional;
    if (api.name === "listen") {
      out.push({ node: call, form: "listen", targetNode: args[0] ?? null, event: stringValue(args[1]), fnNode: args[2] ?? null });
    } else {
      const decorator = call.parent();
      const fn = decorator?.is("decorator") ? decorator.parent()?.field("definition") ?? null : null;
      out.push({ node: fn ?? call, form: "listens_for", targetNode: args[0] ?? null, event: stringValue(args[1]), fnNode: fn });
    }
  }
  return out;
}

export { callOf, decoratorsOf };
