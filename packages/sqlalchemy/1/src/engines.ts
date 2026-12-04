// Engines, connections and sessions: where they are made, and what an
// expression holds.
import type { SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf, calleeOf } from "./bindings.ts";
import {
  annotationCore,
  argsOf,
  assignmentOf,
  boolValue,
  enclosingClass,
  enclosingFunction,
  methodName,
  perFile,
  receiverOf,
  unwrap,
} from "./syntax.ts";

export interface Engine {
  /** The `create_engine(...)` call. */
  node: SgNode;
  /** `create_engine`, `engine_from_config`, `create_async_engine` or `create_mock_engine`. */
  api: string;
  /** The module it comes from: `sqlalchemy`, `sqlalchemy.future`, `sqlalchemy.ext.asyncio`. */
  module: string;
  /** The name it is assigned to, or null. */
  nameNode: SgNode | null;
  /** The URL argument (or the config for `engine_from_config`). */
  urlNode: SgNode | null;
  /** Keyword arguments by name. */
  options: Map<string, SgNode>;
  /** The `keyword_argument` nodes by name, to remove one. */
  optionNodes: Map<string, SgNode>;
  /** A 2.0-style engine: `future=True`, or `create_engine` from `sqlalchemy.future`, or an async engine. */
  future: boolean;
  /** Passes `**kwargs`, so options may be hidden. */
  splat: boolean;
}

const ENGINE_FACTORIES = ["create_engine", "engine_from_config", "create_async_engine", "create_mock_engine"];

/** Engine factory calls in `node`'s subtree. */
export function findEngines(node: SgNode): Engine[] {
  const out: Engine[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = calleeOf(call);
    if (!api || !ENGINE_FACTORIES.includes(api.name)) continue;
    out.push(engineFromCall(call, api.name, api.module));
  }
  return out;
}

function engineFromCall(call: SgNode, api: string, module: string): Engine {
  const args = argsOf(call);
  return {
    node: call,
    api,
    module,
    nameNode: assignmentOf(call)?.nameNode ?? null,
    urlNode: args.positional[0] ?? args.keywords.get("url") ?? args.keywords.get("configuration") ?? null,
    options: args.keywords,
    optionNodes: args.keywordNodes,
    future: module === "sqlalchemy.future" || api === "create_async_engine" || boolValue(args.keywords.get("future")) === true,
    splat: args.splat,
  };
}

export interface SessionFactory {
  /** The `sessionmaker(...)`, `scoped_session(...)`, `Session(...)` or `AsyncSession(...)` call. */
  node: SgNode;
  api: "sessionmaker" | "scoped_session" | "Session" | "AsyncSession" | "async_scoped_session";
  nameNode: SgNode | null;
  /** `bind=` (or a `Session`'s first argument), or null. */
  bindNode: SgNode | null;
  options: Map<string, SgNode>;
  optionNodes: Map<string, SgNode>;
  /** `autocommit=` as written, else null. */
  autocommit: boolean | null;
  /** 2.0-style: `future=True`. */
  future: boolean;
  /** `class_=`, or null. */
  classNode: SgNode | null;
  /** For `scoped_session(sessionmaker(...))`, the inner factory call. */
  innerNode: SgNode | null;
  splat: boolean;
}

const SESSION_FACTORIES = ["sessionmaker", "scoped_session", "Session", "AsyncSession", "async_scoped_session"];

/** `sessionmaker(...)`, `scoped_session(...)`, and `Session(...)`/`AsyncSession(...)` constructions in `node`'s subtree. */
export function findSessionFactories(node: SgNode): SessionFactory[] {
  const out: SessionFactory[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = calleeOf(call);
    if (!api || !SESSION_FACTORIES.includes(api.name)) continue;
    const args = argsOf(call);
    const first = args.positional[0] ? unwrap(args.positional[0]) : null;
    const scoped = api.name === "scoped_session" || api.name === "async_scoped_session";
    out.push({
      node: call,
      api: api.name as SessionFactory["api"],
      nameNode: assignmentOf(call)?.nameNode ?? null,
      bindNode: args.keywords.get("bind") ?? (api.name === "Session" || api.name === "AsyncSession" ? args.positional[0] ?? null : null),
      options: args.keywords,
      optionNodes: args.keywordNodes,
      autocommit: boolValue(args.keywords.get("autocommit")),
      future: boolValue(args.keywords.get("future")) === true,
      classNode: args.keywords.get("class_") ?? null,
      innerNode: scoped && first?.is("call") ? first : null,
      splat: args.splat,
    });
  }
  return out;
}

/** What an expression holds, as far as the code shows. */
export type Holds = "engine" | "connection" | "session" | "sessionFactory" | "query" | "result" | "row" | "inspector";

const ANNOTATION_KINDS: Record<string, Holds> = {
  Engine: "engine",
  AsyncEngine: "engine",
  Connection: "connection",
  AsyncConnection: "connection",
  Session: "session",
  AsyncSession: "session",
  scoped_session: "session",
  async_scoped_session: "session",
  sessionmaker: "sessionFactory",
  Query: "query",
  ResultProxy: "result",
  CursorResult: "result",
  LegacyCursorResult: "result",
  Result: "result",
  Row: "row",
  LegacyRow: "row",
  RowProxy: "row",
  Inspector: "inspector",
};

const QUERY_METHODS = new Set([
  "filter", "filter_by", "join", "outerjoin", "options", "order_by", "group_by", "having", "limit", "offset",
  "distinct", "select_from", "with_entities", "add_columns", "add_entity", "yield_per", "populate_existing",
  "with_for_update", "execution_options", "params", "union", "union_all", "except_", "intersect", "slice",
  "correlate", "enable_eagerloads", "reset_joinpoint", "with_parent", "with_polymorphic", "autoflush",
  "from_self", "select_entity_from", "with_labels", "with_hint", "prefix_with", "suffix_with", "where",
]);

/** The kind of a type annotation (`Session`, `Optional[Session]`, `sa.engine.Engine`), or null. */
export function holdsByAnnotation(annotation: SgNode): Holds | null {
  const core = annotationCore(annotation);
  const head = core.is("generic_type") || core.is("subscript") ? (core.is("subscript") ? core.field("value") : core.children()[0]) : core;
  const api = head ? apiOf(head) : null;
  return api ? ANNOTATION_KINDS[api.name] ?? null : null;
}

/** The kind an expression's value has, from what it is made of. */
export function holdsOf(expr: SgNode, depth = 0): Holds | null {
  if (depth > 16) return null;
  const n = unwrap(expr);
  if (n.is("call")) return holdsOfCall(n, depth);
  if (n.is("identifier")) return holdsOfName(n, depth);
  if (n.is("attribute")) return holdsOfAttribute(n, depth);
  return null;
}

function holdsOfCall(call: SgNode, depth: number): Holds | null {
  const api = calleeOf(call);
  if (api) {
    if (ENGINE_FACTORIES.includes(api.name)) return "engine";
    if (api.name === "Session" || api.name === "AsyncSession" || api.name === "scoped_session" || api.name === "async_scoped_session") return "session";
    if (api.name === "sessionmaker" || api.name === "async_sessionmaker") return "sessionFactory";
    if (api.name === "inspect") {
      const arg = argsOf(call).positional[0];
      return arg && holdsOf(arg, depth + 1) === "engine" ? "inspector" : null;
    }
    return null;
  }
  // A session factory called: SessionLocal(), self.session_maker()
  const fn = call.field("function");
  if (fn && holdsOf(fn, depth + 1) === "sessionFactory") return "session";
  const method = methodName(call);
  const receiver = receiverOf(call);
  if (!receiver) return null;
  const of = holdsOf(receiver, depth + 1);
  if (of === "engine" && (method === "connect" || method === "begin")) return "connection";
  if (of === "sessionFactory" && method === "begin") return "session";
  if (of === "session" && method === "query") return "query";
  if (of === "query" && method && QUERY_METHODS.has(method)) return "query";
  if ((of === "connection" || of === "engine" || of === "session") && method === "execute") return "result";
  if (of === "result" && (method === "first" || method === "one" || method === "one_or_none" || method === "fetchone")) return "row";
  if (of === "sessionFactory" && method === null) return "session";
  return null;
}

/** The value a name was bound to: its assignment, its `with ... as` item, or its parameter's annotation. */
function holdsOfName(name: SgNode, depth: number): Holds | null {
  let defs;
  try {
    defs = symbols("python").definition.get(name);
  } catch {
    defs = undefined;
  }
  const def = defs?.[0];
  const declared = def ? def.nameNode ?? def.node : localBinding(name);
  if (!declared) return null;
  const parent = declared.parent();
  if (!parent) return null;
  // x = <value>, x: T = <value>
  if (parent.is("assignment") && parent.field("left")?.id() === declared.id()) {
    const type = parent.field("type");
    const byType = type ? holdsByAnnotation(type) : null;
    if (byType) return byType;
    const right = parent.field("right");
    return right ? holdsOf(right, depth + 1) : null;
  }
  // with <value> as x
  if (parent.is("as_pattern_target")) {
    const pattern = parent.parent();
    const value = pattern?.children().find((c) => c.isNamed() && !c.is("as_pattern_target"));
    if (!value) return null;
    const held = holdsOf(value, depth + 1);
    // `with Session() as s`, `with engine.connect() as c`, `with factory.begin() as s`
    return held;
  }
  // def f(session: Session)
  if (parent.is("typed_parameter") || parent.is("typed_default_parameter")) {
    const type = parent.field("type");
    return type ? holdsByAnnotation(type) : null;
  }
  // for row in result, [... for row in result], for row in result.fetchall()
  if ((parent.is("for_statement") || parent.is("for_in_clause")) && parent.field("left")?.id() === declared.id()) {
    const right = parent.field("right");
    return right && yieldsRows(right, depth) ? "row" : null;
  }
  return null;
}

/** Whether iterating `expr` gives rows: a result, or its `fetchall()`, `fetchmany()` or `all()`. */
function yieldsRows(expr: SgNode, depth: number): boolean {
  const n = unwrap(expr);
  if (holdsOf(n, depth + 1) === "result") return true;
  if (!n.is("call")) return false;
  const method = methodName(n);
  const receiver = receiverOf(n);
  return !!receiver && (method === "fetchall" || method === "fetchmany" || method === "all") && holdsOf(receiver, depth + 1) === "result";
}

/** Without a definition (no semantic answer): the nearest assignment to the name earlier in its function or module. */
function localBinding(name: SgNode): SgNode | null {
  // A comprehension's variable comes after its first use: `[dict(row) for row in result]`.
  for (let a = name.parent(); a && !a.is("function_definition"); a = a.parent()) {
    if (!a.is("list_comprehension") && !a.is("set_comprehension") && !a.is("dictionary_comprehension") && !a.is("generator_expression")) continue;
    for (const clause of a.children().filter((c) => c.is("for_in_clause"))) {
      const left = clause.field("left");
      if (left?.is("identifier") && left.text() === name.text()) return left;
    }
  }
  const scope = enclosingFunction(name) ?? name.getRoot().root();
  let best: SgNode | null = null;
  for (const id of scope.findAll({ rule: { kind: "identifier", regex: `^${name.text()}$` } })) {
    if (id.range().start.index >= name.range().start.index) break;
    const p = id.parent();
    if ((p?.is("assignment") && p.field("left")?.id() === id.id()) || p?.is("as_pattern_target") || ((p?.is("for_statement") || p?.is("for_in_clause")) && p.field("left")?.id() === id.id()) || p?.is("typed_parameter") || p?.is("typed_default_parameter")) best = id;
  }
  return best;
}

/** `self.session`: what the class assigns to it or annotates it with. */
function holdsOfAttribute(attr: SgNode, depth: number): Holds | null {
  const object = attr.field("object");
  const name = attr.field("attribute")?.text();
  if (!object || !name) return null;
  if (object.is("identifier") && (object.text() === "self" || object.text() === "cls")) {
    const cls = enclosingClass(attr);
    return cls ? holdsOfMember(cls, name, depth) : null;
  }
  return null;
}

const memberCache = perFile(() => new Map<string, Holds | null>());

function holdsOfMember(cls: SgNode, name: string, depth: number): Holds | null {
  const cache = memberCache(cls);
  const key = `${cls.range().start.index}:${name}`;
  if (cache.has(key)) return cache.get(key)!;
  cache.set(key, null);
  let result: Holds | null = null;
  // class-level `session: Session`
  for (const a of cls.findAll({ rule: { kind: "assignment" } })) {
    const left = a.field("left");
    const isSelf = left?.is("attribute") && left.field("object")?.text() === "self" && left.field("attribute")?.text() === name;
    const isClassLevel = left?.is("identifier") && left.text() === name && a.parent()?.parent()?.id() === cls.field("body")?.id();
    if (!isSelf && !isClassLevel) continue;
    const type = a.field("type");
    result = (type ? holdsByAnnotation(type) : null) ?? (a.field("right") ? holdsOf(a.field("right")!, depth + 1) : null);
    if (result) break;
  }
  cache.set(key, result);
  return result;
}
