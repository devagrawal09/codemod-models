import type { SgNode } from "codemod/ast-grep";
import { crawl, type FlowMeta } from "codemod/semantic";
import { FN_KINDS, type Lookups, args, argNode, calleeChain, constValue, declaredType, fieldValues, isTagged, loc, named, resolveCall, resolveIdent, strVal, unwrap } from "./resolve.ts";
import type { Api, Arg, LibrarySecurity, Loc, Sink, SinkHit } from "./types.ts";

/** The libraries a file is read against, indexed for lookup. */
export interface ApiIndex {
  libraries: readonly LibrarySecurity[];
  byModule: Map<string, LibrarySecurity>;
  byGlobal: Map<string, LibrarySecurity>;
  globals: Set<string>;
  /** Last segments of every API written as a method of a value (`query` of `Pool().query`). */
  methods: Set<string>;
  /** Whether some API is a value called as a function (`default()()`). */
  callable: boolean;
}

/** Whether an API pattern (with `*` segments) names this API. */
export function apiMatches(pattern: Api, api: Api): boolean {
  if (pattern === api) return true;
  if (!pattern.includes("*")) return false;
  const want = pattern.split(".");
  const got = api.split(".");
  return want.length === got.length && want.every((segment, index) => segment === "*" || segment === got[index]);
}

const apisOf = (library: LibrarySecurity): Api[] => [
  ...(library.sinks ?? []).map((fact) => fact.api),
  ...(library.sanitizers ?? []).map((fact) => fact.api),
  ...(library.checks ?? []).map((fact) => fact.api),
  ...Object.keys(library.callbacks ?? {}),
  ...(library.propagators ?? []).flatMap((fact) => (fact.api ? [fact.api] : [])),
  ...(library.actions ?? []).map((fact) => fact.api),
  ...(library.guards ?? []).map((fact) => fact.api),
  ...(library.crypto ?? []).map((fact) => fact.api),
  ...(library.switches ?? []).map((fact) => fact.api),
  ...(library.requestFields ?? []).map((fact) => fact.api),
  ...(library.inert ?? []),
];

/** Index libraries by module, global name and value-method name. */
export function indexLibraries(libraries: readonly LibrarySecurity[]): ApiIndex {
  const byModule = new Map<string, LibrarySecurity>();
  const byGlobal = new Map<string, LibrarySecurity>();
  const methods = new Set<string>();
  let callable = false;
  for (const library of libraries) {
    for (const module of library.library.modules) if (!byModule.has(module)) byModule.set(module, library);
    for (const name of library.library.globals ?? []) if (!byGlobal.has(name)) byGlobal.set(name, library);
    for (const api of apisOf(library)) {
      const cut = api.lastIndexOf(").");
      if (cut >= 0) methods.add(api.slice(cut + 2).split(".").at(-1)!);
      if (api.endsWith("()()")) callable = true;
    }
  }
  return { libraries, byModule, byGlobal, globals: new Set(byGlobal.keys()), methods, callable };
}

/** The library a module specifier or a global name belongs to: the module itself, or a path under it. */
export function libraryOf(index: ApiIndex, module: string, imported: string): LibrarySecurity | null {
  if (module === "global") return index.byGlobal.get(imported.split(".")[0]!) ?? null;
  const exact = index.byModule.get(module);
  if (exact) return exact;
  for (const [name, library] of index.byModule) if (module.startsWith(`${name}/`)) return library;
  return null;
}

/** An API of a modeled library that an expression reaches. */
export interface ApiRef {
  library: LibrarySecurity;
  /** The API path: `exec`, `Pool().query`. For a value, it ends in `()`. */
  api: Api;
  /** `call`: the callee starts at a module binding. `value`: a method of a value a library call made. `declared-type`: the receiver's declared type names the library. `reference`: an export named, not called. */
  via: "call" | "value" | "declared-type" | "reference";
  /** The call that made the receiver, for `value`. */
  origin?: SgNode;
  /** The receiver reaches this function through a parameter: other callers may pass another value. */
  interprocedural?: boolean;
  /** Where the module binding or the receiver is defined. */
  definedAt?: Loc;
}

/** One call or `new` that reaches a modeled library's API. */
export interface ApiHit extends ApiRef {
  node: SgNode;
}

const valueApis = Symbol("valueApis");

/** What a file is resolved with. Keep node results on this analysis context. */
export interface ApiContext {
  index: ApiIndex;
  lookups: Lookups;
  [valueApis]?: Map<string, ApiRef | null>;
}

const isCall = (node: SgNode) => node.kind() === "call_expression" || node.kind() === "new_expression";

function byDeclaredType(decl: SgNode | null | undefined, ctx: ApiContext): ApiRef | null {
  const type = declaredType(decl);
  if (!type) return null;
  const head = type.kind() === "nested_type_identifier" ? type.find({ rule: { kind: "identifier" } }) ?? type : type;
  const resolution = resolveIdent(head, ctx.lookups.definition, ctx.index.globals);
  if (resolution.status !== "module") return null;
  const library = libraryOf(ctx.index, resolution.module, resolution.imported);
  if (!library?.types) return null;
  const nested = type.kind() === "nested_type_identifier";
  if (nested !== (resolution.imported === "*")) return null;
  const name = nested ? type.field("name")?.text() : resolution.imported.split(".").at(-1);
  for (const [api, names] of Object.entries(library.types)) {
    if ((name && names.includes(name)) || (name === "default" && api === "default()")) {
      return { library, api, via: "declared-type", definedAt: loc(type) };
    }
  }
  return null;
}

/**
 * A parameter whose function is called with a library value: the value one of its callers passes
 * (`module.exports = (app, passport) => ...` called as `require("./routes")(app, passport)`).
 * Other callers may pass something else, so the result is marked as reaching through a parameter.
 */
async function byArgument(parameter: SgNode, ctx: ApiContext, depth: number, mayCrawl: boolean): Promise<ApiRef | null> {
  const fn = parameter.ancestors().find((ancestor) => FN_KINDS.has(String(ancestor.kind())));
  if (!fn || depth > 8) return null;
  const list = fn.field("parameters");
  const index = list ? named(list).findIndex((candidate) => candidate.equals(parameter) || candidate.contains(parameter)) : 0;
  if (index < 0) return null;
  let edges;
  try {
    edges = ctx.lookups.callers.get(fn) ?? [];
  } catch {
    return null;
  }
  for (const edge of edges.slice(0, 8)) {
    const site = edge.site;
    if (!site || !isCall(site)) continue;
    const made = await valueApi(args(site)[index], ctx, depth + 1, mayCrawl);
    if (made) return { ...made, interprocedural: true };
  }
  return null;
}

/** A parameter of a function passed to an API whose `callbacks` fact says what it receives. */
async function byCallback(decl: SgNode, ctx: ApiContext, depth: number): Promise<ApiRef | null> {
  const parameters = decl.ancestors().find((a) => a.kind() === "formal_parameters") ?? (decl.parent()?.kind() === "arrow_function" ? decl.parent() : null);
  const fn = parameters?.kind() === "arrow_function" ? parameters : parameters?.parent();
  if (!parameters || !fn || !FN_KINDS.has(String(fn.kind())) || fn.parent()?.kind() !== "arguments") return null;
  const call = fn.parent()!.parent();
  if (!call || !isCall(call)) return null;
  const position = parameters.kind() === "arrow_function" ? 0 : named(parameters).findIndex((parameter) => parameter.equals(decl) || parameter.find({ rule: { kind: "identifier" } })?.equals(decl) === true || decl.ancestors().some((a) => a.equals(parameter)));
  const ref = await apiOfCall(call, ctx, depth + 1);
  const fact = ref ? Object.entries(ref.library.callbacks ?? {}).find(([pattern]) => apiMatches(pattern, ref.api))?.[1] : undefined;
  if (!ref || !fact || fact.param !== position) return null;
  return { library: ref.library, api: fact.is, via: "value", origin: call, definedAt: loc(decl) };
}

/**
 * A name a module of the repository exports by destructuring (`export const { auth } = NextAuth(...)`):
 * the value destructured, with the name as a member. The engine's definition lookup stops at the
 * import for these, so the exporting file is read through `imports`.
 */
async function destructuredExport(use: SgNode, module: string, name: string, ctx: ApiContext, depth: number, mayCrawl: boolean): Promise<ApiRef | null> {
  const edges = ctx.lookups.imports.get(use.getRoot().root()) ?? [];
  const target = edges.find((edge) => edge.specifier === module)?.node;
  if (!target) return null;
  for (const decl of target.findAll({ rule: { kind: "variable_declarator", has: { field: "name", kind: "object_pattern" } } })) {
    if (!decl.ancestors().some((a) => a.kind() === "export_statement")) continue;
    for (const part of decl.field("name")!.children()) {
      const local = part.kind() === "pair_pattern" ? part.field("value")?.text() : part.kind() === "shorthand_property_identifier_pattern" ? part.text() : null;
      if (local !== name) continue;
      const key = part.kind() === "pair_pattern" ? part.field("key")?.text() ?? name : name;
      const made = await valueApi(decl.field("value"), ctx, depth + 1, mayCrawl);
      if (made) return { ...made, api: `${made.api}.${key}` };
    }
  }
  return null;
}

/**
 * A name a CommonJS module of the repository exports (`module.exports = new Pool()`,
 * `exports.db = ...`, `module.exports = { db }`): the value exported. The engine's definition
 * lookup stops at the `require()` for these.
 */
async function commonJsExport(use: SgNode, module: string, imported: string, ctx: ApiContext, depth: number, mayCrawl: boolean): Promise<ApiRef | null> {
  const target = (ctx.lookups.imports.get(use.getRoot().root()) ?? []).find((edge) => edge.specifier === module)?.node;
  if (!target) return null;
  const [name, ...rest] = imported === "*" || imported === "default" || imported === "" ? ["default"] : imported.split(".");
  let value: SgNode | null = null;
  for (const assignment of target.findAll({ rule: { kind: "assignment_expression" } })) {
    const left = assignment.field("left")?.text().replace(/\s+/g, "") ?? "";
    const right = unwrap(assignment.field("right"));
    if (!right) continue;
    if (left === "module.exports") {
      if (name === "default") value = right;
      else if (right.kind() === "object") {
        for (const child of right.children()) {
          if (child.kind() === "pair" && child.field("key")?.text() === name) value = unwrap(child.field("value"));
          else if (child.kind() === "shorthand_property_identifier" && child.text() === name) {
            const declared = target.findAll({ rule: { kind: "variable_declarator" } }).find((decl) => decl.field("name")?.kind() === "identifier" && decl.field("name")!.text() === name);
            value = unwrap(declared?.field("value")) ?? child;
          }
        }
      }
    } else if (left === `module.exports.${name}` || left === `exports.${name}`) value = right;
  }
  if (!value) return null;
  const made = await valueApi(value, ctx, depth + 1, mayCrawl);
  return made ? { ...made, api: [made.api, ...rest].join(".") } : null;
}

/**
 * The library value an expression holds: the call that made it (`new Pool()`, `await
 * pool.connect()`), followed through variables, class fields, imports of the repository's own
 * modules and, last, dataflow and declared types. Null when it is not a modeled library's value.
 */
export async function valueApi(expression: SgNode | null | undefined, ctx: ApiContext, depth = 0, mayCrawl = true): Promise<ApiRef | null> {
  const node = unwrap(expression);
  if (!node || depth > 14) return null;
  const memo = ctx[valueApis] ?? (Object.isExtensible(ctx) ? (ctx[valueApis] = new Map()) : undefined);
  // Recursive caller arguments revisit the same node. Keep depth and crawl mode
  // separate so a hit or miss cannot change which branch wins within the limits.
  const key = `${depth}:${mayCrawl}:${node.key()}`;
  const cached = memo?.get(key);
  if (cached !== undefined) return cached;
  const result = await resolveValueApi(node, ctx, depth, mayCrawl);
  memo?.set(key, result);
  return result;
}

async function resolveValueApi(node: SgNode, ctx: ApiContext, depth: number, mayCrawl: boolean): Promise<ApiRef | null> {
  const { definition } = ctx.lookups;
  if (isCall(node)) {
    const callee = resolveCall(node, definition, ctx.index.globals);
    if (callee?.resolution.status === "module") {
      const library = libraryOf(ctx.index, callee.resolution.module, callee.resolution.imported);
      if (library) return { library, api: `${callee.path}()`, via: "value", origin: node, definedAt: callee.resolution.definedAt };
      if (!/^[./]/.test(callee.resolution.module)) return null;
    }
    const fn = unwrap(node.kind() === "new_expression" ? node.field("constructor") : node.field("function"));
    if (fn?.kind() === "member_expression") {
      const inner = await valueApi(fn.field("object"), ctx, depth + 1, mayCrawl);
      return inner ? { ...inner, api: `${inner.api}.${fn.field("property")?.text() ?? "?"}()`, via: inner.via === "reference" ? "value" : inner.via, origin: inner.origin ?? node } : null;
    }
    if (fn?.kind() === "identifier") {
      const inner = await valueApi(fn, ctx, depth + 1, false);
      return inner && inner.api && inner.via !== "reference" ? { ...inner, api: `${inner.api}()`, via: "value", origin: inner.origin ?? node } : null;
    }
    return null;
  }
  if (node.kind() === "member_expression") {
    const object = unwrap(node.field("object"));
    if (object?.kind() === "this") {
      const { values, decl } = fieldValues(node);
      for (const value of values) {
        const made = await valueApi(value, ctx, depth + 1, mayCrawl);
        if (made) return made;
      }
      return byDeclaredType(decl, ctx);
    }
    const inner = await valueApi(object, ctx, depth + 1, mayCrawl);
    if (inner) return { ...inner, api: `${inner.api}.${node.field("property")?.text() ?? "?"}` };
    const stored = ctx.lookups.contextSources?.get(node);
    if (stored?.length !== 1) return null;
    const origin = await valueApi(stored[0]!.node, ctx, depth + 1, mayCrawl);
    // Registration proves this origin on a framework invocation, not on
    // arbitrary calls to the same function.
    return origin ? { ...origin, interprocedural: true } : null;
  }
  if (node.kind() !== "identifier") return null;
  const resolution = resolveIdent(node, definition, ctx.index.globals);
  if (resolution.status === "module") {
    const library = libraryOf(ctx.index, resolution.module, resolution.imported);
    if (library) return { library, api: resolution.imported === "*" ? "" : resolution.imported, via: "reference", definedAt: resolution.definedAt };
    if (!/^[./]/.test(resolution.module)) return null;
    return (await destructuredExport(node, resolution.module, resolution.imported, ctx, depth, mayCrawl)) ?? (await commonJsExport(node, resolution.module, resolution.imported, ctx, depth, mayCrawl));
  }
  if (resolution.status === "local") {
    const decl = resolution.node;
    if (decl.kind() === "variable_declarator" && decl.field("name")?.kind() === "identifier") {
      const made = await valueApi(decl.field("value"), ctx, depth + 1, mayCrawl);
      if (made) return made;
    }
    if (decl.kind() === "variable_declarator" && decl.field("name")?.kind() === "object_pattern") {
      const def = definition.get(node)?.[0]?.node;
      const chain = def ? [def, ...def.ancestors()] : [];
      const pair = chain.find((a) => a.kind() === "pair_pattern");
      const key = pair ? pair.field("key")?.text() : chain.find((a) => a.kind() === "shorthand_property_identifier_pattern")?.text();
      const made = key ? await valueApi(decl.field("value"), ctx, depth + 1, mayCrawl) : null;
      if (made) return { ...made, api: `${made.api}.${key}` };
    }
    const typed = byDeclaredType(decl, ctx);
    if (typed) return typed;
    const handed = await byCallback(decl, ctx, depth);
    if (handed) return handed;
    if (resolution.declKind === "parameter") {
      const passed = await byArgument(decl, ctx, depth, mayCrawl);
      if (passed) return passed;
    }
    if (FN_KINDS.has(String(decl.kind())) || decl.kind() === "class_declaration") return null;
  }
  if (!mayCrawl) return null;
  try {
    const reached = await crawl<FlowMeta>([ctx.lookups.flow.sources, ctx.lookups.flow.returns], node, { maxDepth: 8, maxSteps: 5_000 });
    const crossed = (start: SgNode) => {
      for (let current: SgNode | undefined = start; current; ) {
        const edge = reached.get(current);
        if (!edge) return false;
        if (edge.crossing === "out" || edge.kind === "parameter") return true;
        current = edge.from;
      }
      return false;
    };
    for (const [reachedNode, edge] of reached) {
      if (!edge) continue;
      const candidate = unwrap(reachedNode);
      if (!candidate || !isCall(candidate)) continue;
      const made = await valueApi(candidate, ctx, depth + 1, false);
      if (made) return { ...made, interprocedural: crossed(reachedNode) };
    }
  } catch {
    return null;
  }
  return null;
}

/** Names a file binds from modules, plus what it derives from them: only calls that start at one are resolved. */
function boundNames(file: SgNode, index: ApiIndex): Set<string> {
  const bound = new Set<string>([...index.globals, "globalThis", "window", "self", "global"]);
  for (const spec of file.findAll({ rule: { kind: "import_specifier" } })) bound.add((spec.field("alias") ?? spec.field("name"))?.text() ?? "");
  for (const ns of file.findAll({ rule: { kind: "namespace_import" } })) bound.add(named(ns)[0]?.text() ?? "");
  for (const clause of file.findAll({ rule: { kind: "import_clause" } })) for (const child of named(clause)) if (child.kind() === "identifier") bound.add(child.text());
  for (const decl of file.findAll({ rule: { kind: "variable_declarator" } })) {
    const value = unwrap(decl.field("value"));
    if (!value) continue;
    const viaModule = value.find({ rule: { kind: "call_expression", has: { field: "function", regex: "^(require|import)$" } } }) !== null || /^(require|import)\(/.test(value.text());
    const source = value.kind() === "call_expression" && /^(util\.)?promisify$/.test(value.field("function")?.text() ?? "") ? unwrap(args(value)[0]) : value;
    const head = source && (source.kind() === "identifier" || source.kind() === "member_expression") ? calleeChain(source).root?.text() ?? "" : "";
    if (!viaModule && !(head !== "" && bound.has(head))) continue;
    const name = decl.field("name");
    if (name?.kind() === "identifier") bound.add(name.text());
    else for (const part of name?.findAll({ rule: { any: [{ kind: "shorthand_property_identifier_pattern" }, { kind: "identifier" }] } }) ?? []) bound.add(part.text());
  }
  return bound;
}

const boundCache = new Map<string, Set<string>>();

/** The API a call or `new` reaches, or null. */
export async function apiOfCall(call: SgNode, ctx: ApiContext, depth = 0): Promise<ApiRef | null> {
  const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  if (!fn) return null;
  const { root, members } = calleeChain(fn);
  if (!root) return null;
  const file = call.getRoot();
  const cacheKey = `${file.filename()}#${ctx.index.libraries.length}`;
  let bound = boundCache.get(cacheKey);
  if (!bound) boundCache.set(cacheKey, (bound = boundNames(file.root(), ctx.index)));
  const inline = root.kind() === "call_expression" && /^(require|import|promisify|util\.promisify)$/.test(root.field("function")?.text() ?? "");
  if (inline || (root.kind() === "identifier" && bound.has(root.text()))) {
    const callee = resolveCall(call, ctx.lookups.definition, ctx.index.globals);
    if (callee?.resolution.status === "module") {
      const library = libraryOf(ctx.index, callee.resolution.module, callee.resolution.imported);
      if (library) return { library, api: callee.path, via: "call", definedAt: callee.resolution.definedAt };
      if (!/^[./]/.test(callee.resolution.module)) return null;
    }
  }
  if (members.length === 0 && root.kind() === "identifier" && ctx.index.callable && depth < 4) {
    const value = await valueApi(root, ctx, depth + 1, false);
    if (!value || !value.api || value.via === "reference") return null;
    return { ...value, api: value.api.endsWith("()") ? `${value.api}()` : value.api, via: "value" };
  }
  if (members.length === 0 || fn.kind() !== "member_expression") return null;
  const last = members.at(-1)!;
  const viaParameter = root.kind() === "identifier" && !bound.has(root.text()) && resolveIdent(root, ctx.lookups.definition, ctx.index.globals).status === "local" && (resolveIdent(root, ctx.lookups.definition, ctx.index.globals) as { declKind?: string }).declKind === "parameter";
  if (!ctx.index.methods.has(last) && !viaParameter) return null;
  const receiver = await valueApi(fn.field("object"), ctx, depth + 1);
  if (!receiver) return null;
  if (receiver.via === "reference") return { ...receiver, api: receiver.api === "" || receiver.api === "default" ? last : `${receiver.api}.${last}`, via: "call" };
  if (!receiver.api) return null;
  return { ...receiver, api: `${receiver.api}.${last}` };
}

/** The API an expression is: a call's API, or an export named without being called (`app.use(helmet)`). */
export async function apiOfExpression(expression: SgNode, ctx: ApiContext): Promise<ApiRef | null> {
  const node = unwrap(expression);
  if (!node) return null;
  if (isCall(node)) return apiOfCall(node, ctx);
  const value = await valueApi(node, ctx, 0, false);
  return value && value.api ? value : null;
}

/** Every call and `new` under `root` that reaches a modeled library's API. */
export async function apiCalls(root: SgNode, ctx: ApiContext): Promise<ApiHit[]> {
  const hits: ApiHit[] = [];
  for (const call of root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
    const ref = await apiOfCall(call, ctx);
    if (ref) hits.push({ ...ref, node: call });
  }
  return hits;
}

/** The nodes a fact's `args` select on a call. */
export function selectArgs(call: SgNode, selectors: readonly Arg[], ctx: ApiContext): SgNode[] {
  const out: SgNode[] = [];
  for (const selector of selectors) {
    const node = argNode(call, selector, ctx.lookups.definition, selectors);
    if (node) out.push(node);
  }
  return out;
}

function whenHolds(call: SgNode, sink: Sink, ctx: ApiContext): boolean {
  if (isTagged(call)) return false;
  if (sink.unless && argNode(call, sink.unless.arg, ctx.lookups.definition)) return false;
  if (!sink.when) return true;
  const node = constValue(argNode(call, sink.when.arg, ctx.lookups.definition), ctx.lookups.definition);
  if (!node) return false;
  if (typeof sink.when.equals === "boolean") return node.text() === String(sink.when.equals);
  return strVal(node) === sink.when.equals;
}

/** The sink calls among API hits: each sink fact whose API the hit reaches and whose `when` holds. A tagged template is never a sink by position. */
export function sinkHitsOf(hits: readonly ApiHit[], ctx: ApiContext): SinkHit[] {
  const out: SinkHit[] = [];
  for (const hit of hits) {
    for (const sink of hit.library.sinks ?? []) {
      if (!apiMatches(sink.api, hit.api) || !whenHolds(hit.node, sink, ctx)) continue;
      out.push({ call: hit.node, kind: sink.kind, args: selectArgs(hit.node, sink.args, ctx), api: `${hit.library.library.name}.${sink.api}`, variant: sink.variant, library: hit.library.library.name });
    }
  }
  return out;
}

/** Module specifiers a file imports or requires that are packages (not relative, not the repository's own aliases) and that no library in `index` or name in `known` covers. */
export function unmodeledImports(root: SgNode, index: ApiIndex, known: readonly string[] = []): { module: string; line: number }[] {
  const out: { module: string; line: number }[] = [];
  const seen = new Set<string>();
  const add = (specifier: string | null, node: SgNode) => {
    if (!specifier || /^[./~#]|^@\//.test(specifier) || seen.has(specifier)) return;
    seen.add(specifier);
    if (libraryOf(index, specifier, "")) return;
    if (known.some((name) => specifier === name || specifier.startsWith(`${name}/`))) return;
    out.push({ module: specifier, line: node.range().start.line + 1 });
  };
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "export_statement" }] } })) add(strVal(statement.field("source")), statement);
  for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", regex: "^(require|import)$" } } })) add(strVal(args(call)[0]), call);
  return out;
}
