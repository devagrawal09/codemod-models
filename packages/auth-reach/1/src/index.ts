import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl } from "codemod/semantic";
import { type ActionKind, type ApiContext, type ApiHit, type BeforeHit, type EntryPointHit, type Evidence, type FrameworkSecurity, type GuardApi, type LibrarySecurity, type Loc, securityFacts } from "@codemod-models/security-facts-1";

/** What the analysis decided about one entry point. */
export type ReachVerdict = "unguarded" | "guarded" | "needs_review" | "unknown" | "no-action";

/** A sensitive action an entry point reaches. */
export interface ReachedAction extends Loc {
  kind: ActionKind;
  api: string;
  library: string;
  /** Calls between the handler and the function the action is in. */
  hops: number;
}

/** One entry point, the sensitive actions it reaches, and the guard before them. JSON. */
export interface Reach extends Loc {
  rule: "auth-reach";
  verdict: ReachVerdict;
  entry: { label: string; kind: EntryPointHit["kind"]; method: string | null; path: string | null; handler: Loc | null };
  actions: readonly ReachedAction[];
  guard: (Loc & { how: string; label: string }) | null;
  /** What runs before the handler, as labels, with what each was taken for. */
  before: readonly { label: string; scope: BeforeHit["scope"]; is: "guard" | "not-a-guard" | "unclassified" }[];
  why: string;
  evidence: readonly Evidence[];
}

/** The action kinds an audit counts unless told otherwise. */
export const SENSITIVE: readonly ActionKind[] = ["db-write", "db-delete", "exec", "fs-write", "fs-delete", "payment", "email", "admin"];

/** What `reach()` reads an entry point against. */
export interface ReachOptions {
  ctx: ApiContext;
  frameworks: readonly FrameworkSecurity[];
  /** The action kinds that count. Default `SENSITIVE`. */
  kinds?: readonly ActionKind[];
  /** How many calls below the handler the walk goes. Default 8. */
  maxDepth?: number;
  /**
   * Package names that may hold a guard although no model says so (a caller's list of auth
   * libraries). Given this, middleware imported from any other package is taken as not a guard;
   * without it, every middleware no model classifies keeps a route at `needs_review`.
   */
  authPackages?: readonly string[];
}

const WRITES = /^\s*(insert|update|replace|merge|upsert|create|alter|grant|revoke|set)\b/i;
const DELETES = /^\s*(delete|drop|truncate)\b/i;
const READS = /^\s*(select|show|with|explain|describe|pragma|values)\b/i;
const AUTH_PROOFS = new Set(["authentication", "authorization"]);

/**
 * Auth reach over the engine's call graph. It knows no library and no framework: entry points,
 * guards and sensitive actions arrive as facts.
 *
 * ```ts
 * const facts = securityFacts();
 * const ctx = facts.context(libraries, "typescript");
 * const entries = frameworks.flatMap((framework) => framework.entryPoints(root));
 * const reached = await authReach().reach(entries, { ctx, frameworks });
 * ```
 */
export function authReach() {
  const facts = securityFacts();
  const { loc, strVal, unwrap, constValue, isTagged, args } = facts.syntax;
  const FUNCTIONS = new Set(["function_declaration", "function_expression", "arrow_function", "method_definition", "generator_function_declaration"]);

  /** The function a name is declared as, in any workspace file, when a framework model did not find it. */
  const declaredFunction = (node: SgNode, ctx: ApiContext): SgNode | null => {
    const name = unwrap(node);
    if (name?.kind() !== "identifier") return null;
    const def = ctx.lookups.definition.get(name)?.[0]?.node;
    if (!def) return null;
    for (const candidate of [def, ...def.ancestors().slice(0, 3)]) {
      if (FUNCTIONS.has(candidate.kind())) return candidate;
      if (candidate.kind() === "variable_declarator") {
        const value = unwrap(candidate.field("value"));
        return value && FUNCTIONS.has(value.kind()) ? value : null;
      }
    }
    return null;
  };

  /** Whether what runs first comes from a package that is not on the caller's list of auth libraries. */
  const outsideAuthPackages = (node: SgNode, options: ReachOptions): boolean => {
    if (!options.authPackages) return false;
    const value = unwrap(node);
    if (!value) return false;
    const { definition } = options.ctx.lookups;
    const globals = options.ctx.index.globals;
    let resolution = null;
    if (value.kind() === "call_expression" || value.kind() === "new_expression") resolution = facts.syntax.resolveCall(value, definition, globals)?.resolution ?? null;
    else {
      const head = facts.syntax.calleeChain(value).root;
      resolution = head?.kind() === "identifier" ? facts.syntax.resolveIdent(head, definition, globals) : null;
    }
    if (resolution?.status !== "module" || /^[./~#]|^@\//.test(resolution.module) || resolution.module === "global") return false;
    return !options.authPackages.some((name) => resolution.module === name || resolution.module.startsWith(`${name}/`));
  };

  /**
   * The package of a call in a handler, before its first action, that comes from the caller's list of
   * auth libraries and has no model. The call is followed like any library value, so a session
   * helper the repository builds from the library in another file counts.
   */
  const unmodeledAuthCall = async (fn: SgNode, options: ReachOptions, before: number): Promise<string | null> => {
    if (!options.authPackages) return null;
    const { index, lookups } = options.ctx;
    const stubs: LibrarySecurity[] = options.authPackages.filter((name) => !facts.libraryOf(index, name, "*")).map((name) => ({ library: { name, ecosystem: "npm", modules: [name], modeledFor: "none" } }));
    if (!stubs.length) return null;
    const stubCtx: ApiContext = { index: facts.context(stubs, lookups.language).index, lookups };
    for (const call of fn.findAll({ rule: { kind: "call_expression" } })) {
      if (call.range().start.index > before) continue;
      const made = (await facts.apiOfCall(call, stubCtx)) ?? (await facts.valueApi(call, stubCtx));
      if (made) return made.library.library.name;
    }
    return null;
  };

  /** Whether a check that throws is inside a `try` whose `catch` neither rejects nor throws again: then it stops nothing. */
  const swallowed = (call: SgNode, fn: SgNode, rejections: readonly SgNode[]): boolean => {
    const attempt = call.ancestors().find((ancestor) => ancestor.kind() === "try_statement");
    if (!attempt || !fn.contains(attempt)) return false;
    const body = attempt.field("body");
    if (!body || !body.contains(call)) return false;
    const handler = attempt.field("handler");
    if (!handler) return false;
    return !rejections.some((rejection) => handler.contains(rejection)) && handler.find({ rule: { kind: "throw_statement" } }) === null;
  };
  const hitCache = new Map<string, ApiHit[]>();

  const hitsIn = async (fn: SgNode, ctx: ApiContext): Promise<ApiHit[]> => {
    const key = `${fn.getRoot().filename()}:${fn.key()}`;
    let hits = hitCache.get(key);
    if (!hits) hitCache.set(key, (hits = await facts.apiCalls(fn, ctx)));
    return hits;
  };

  /** The statement a `db-raw` action runs, as its first keyword decides: a write, a delete, a read, or unknown. */
  const rawKind = (hit: ApiHit, statement: Parameters<typeof facts.argNode>[1] | undefined, ctx: ApiContext): ActionKind | "db-raw" => {
    if (statement === undefined) return "db-raw";
    let node = isTagged(hit.node) ? args(hit.node)[0] ?? null : facts.argNode(hit.node, statement, ctx.lookups.definition);
    node = constValue(node, ctx.lookups.definition) ?? unwrap(node);
    while (node?.kind() === "binary_expression") node = unwrap(node.field("left"));
    const text = node?.kind() === "template_string" ? node.text().slice(1).split("${")[0]! : strVal(node);
    if (text === null || text === undefined) return "db-raw";
    if (WRITES.test(text)) return "db-write";
    if (DELETES.test(text)) return "db-delete";
    if (READS.test(text)) return "db-read";
    return "db-raw";
  };

  const guardFact = (hit: { library: ApiHit["library"]; api: string }): GuardApi | null => hit.library.guards?.find((fact) => facts.apiMatches(fact.api, hit.api) && AUTH_PROOFS.has(fact.proves)) ?? null;

  /** Whether a function is a guard: a library check inside it, an identity read it rejects on, or a credential read it rejects on. */
  const guardIn = async (fn: SgNode, options: ReachOptions, depth = 0): Promise<{ at: SgNode; how: string } | null> => {
    const shapes = options.frameworks.map((framework) => framework.guardShape(fn));
    const reads = shapes.flatMap((shape) => shape.reads);
    const rejects = shapes.flatMap((shape) => shape.rejects);
    const refuses = rejects.some((rejection) => rejection.how !== "not-found");
    for (const hit of await hitsIn(fn, options.ctx)) {
      const fact = guardFact(hit);
      if (!fact) continue;
      if (fact.as === "check") {
        if (swallowed(hit.node, fn, rejects.map((rejection) => rejection.node))) continue;
        return { at: hit.node, how: `${hit.library.library.name}.${hit.api} rejects an invalid caller` };
      }
      if (fact.as === "identity" && refuses) return { at: hit.node, how: `${hit.library.library.name}.${hit.api} reads the caller, and the function rejects without one` };
      if (fact.as === "middleware") return { at: hit.node, how: `${hit.library.library.name}.${hit.api} is a rejecting middleware` };
    }
    if (reads.length && refuses) return { at: reads[0]!.node, how: `reads ${reads[0]!.what} and can reject (${rejects.find((rejection) => rejection.how !== "not-found")!.how})` };
    if (depth >= 2) return null;
    for (const returned of fn.findAll({ rule: { kind: "return_statement" } })) {
      const value = unwrap(returned.children().find((child) => child.isNamed()));
      if (!value || !FUNCTIONS.has(value.kind())) continue;
      const inner = await guardIn(value, options, depth + 1);
      if (inner) return { at: inner.at, how: `wraps the handler in a function that ${inner.how}` };
    }
    const body = unwrap(fn.field("body"));
    if (body && FUNCTIONS.has(body.kind())) {
      const inner = await guardIn(body, options, depth + 1);
      if (inner) return { at: inner.at, how: `wraps the handler in a function that ${inner.how}` };
    }
    try {
      const called = await crawl(callGraph(options.ctx.lookups.language).callees, fn, { maxDepth: 1, maxSteps: 500 });
      for (const [callee, edge] of called) {
        if (!edge || callee.equals(fn)) continue;
        const inner = await guardIn(callee, options, depth + 1);
        if (inner && (refuses || inner.how.includes("rejects an invalid caller"))) return { at: inner.at, how: `calls a function where ${inner.how}` };
      }
    } catch {
      return null;
    }
    return null;
  };

  async function reachOf(entry: EntryPointHit, options: ReachOptions): Promise<Reach> {
    const { ctx } = options;
    const kinds = new Set<string>(options.kinds ?? SENSITIVE);
    const at = loc(entry.site);
    const base = { ...at, rule: "auth-reach" as const, entry: { label: entry.label, kind: entry.kind, method: entry.method ?? null, path: entry.path ?? null, handler: entry.fn ? loc(entry.fn) : null } };
    const entryEvidence: Evidence = { ...at, role: "entry-point", note: entry.label, by: "syntax" };

    const before: Reach["before"][number][] = [];
    let guard: Reach["guard"] = null;
    for (const item of entry.before) {
      const ref = await facts.apiOfExpression(item.node, ctx);
      const fact = ref ? guardFact(ref) : null;
      if (fact && fact.as !== "identity") {
        before.push({ label: item.label, scope: item.scope, is: "guard" });
        guard ??= { ...loc(item.node), how: `${ref!.library.library.name}.${ref!.api} (${fact.proves}) runs before the handler (${item.scope})`, label: item.label };
        continue;
      }
      const itemFn = item.fn ?? declaredFunction(item.node, ctx);
      if (itemFn) {
        const inner = await guardIn(itemFn, options);
        before.push({ label: item.label, scope: item.scope, is: inner ? "guard" : "not-a-guard" });
        if (inner) guard ??= { ...loc(item.node), how: `${item.label} runs before the handler (${item.scope}): it ${inner.how}`, label: item.label };
        continue;
      }
      before.push({ label: item.label, scope: item.scope, is: ref || outsideAuthPackages(item.node, options) ? "not-a-guard" : "unclassified" });
    }

    if (!entry.fn) {
      return { ...base, verdict: guard ? "guarded" : "unknown", actions: [], guard, before, why: "the handler's function is not in reach of the analysis, so what it does is not known", evidence: [entryEvidence] };
    }

    const depths = new Map<string, { fn: SgNode; hops: number }>();
    depths.set(entry.fn.key(), { fn: entry.fn, hops: 0 });
    let limit: string | null = null;
    try {
      const reached = await crawl(callGraph(ctx.lookups.language).callees, entry.fn, { maxDepth: options.maxDepth ?? 8, maxSteps: 5_000 });
      for (const [fn] of reached) {
        let hops = 0;
        for (let current: SgNode | undefined = fn; current && reached.get(current); current = reached.get(current)!.from) hops += 1;
        if (!depths.has(fn.key())) depths.set(fn.key(), { fn, hops });
      }
    } catch {
      limit = "the walk of the call graph hit its limit";
    }

    const actions: ReachedAction[] = [];
    const seen = new Set<string>();
    let firstInHandler = Number.POSITIVE_INFINITY;
    for (const { fn, hops } of depths.values()) {
      for (const hit of await hitsIn(fn, ctx)) {
        for (const fact of hit.library.actions ?? []) {
          if (!facts.apiMatches(fact.api, hit.api)) continue;
          const kind = fact.kind === "db-raw" ? rawKind(hit, fact.statement, ctx) : fact.kind;
          if (!kinds.has(kind)) continue;
          const place = loc(hit.node);
          const key = `${place.file}:${place.line}:${kind}`;
          if (seen.has(key)) continue;
          seen.add(key);
          actions.push({ ...place, kind: kind as ActionKind, api: hit.api, library: hit.library.library.name, hops });
          if (hops === 0) firstInHandler = Math.min(firstInHandler, hit.node.range().start.index);
        }
      }
    }
    actions.sort((a, b) => a.hops - b.hops || a.file.localeCompare(b.file) || a.line - b.line);

    if (!guard) {
      const inline = await guardIn(entry.fn, options);
      if (inline && (inline.at.getRoot().filename() !== entry.fn.getRoot().filename() || inline.at.range().start.index <= firstInHandler)) {
        guard = { ...loc(inline.at), how: `the handler ${inline.how}`, label: "inline" };
      }
    }

    const evidence: Evidence[] = [entryEvidence];
    if (guard) evidence.push({ file: guard.file, line: guard.line, role: "guard", note: guard.how, by: "symbols" });
    for (const action of actions.slice(0, 5)) evidence.push({ file: action.file, line: action.line, role: "action", note: `${action.library}.${action.api}: ${action.kind}${action.hops ? `, ${action.hops} call(s) below the handler` : ""}`, by: action.hops ? "callGraph" : "symbols" });

    if (actions.length === 0) {
      return { ...base, verdict: "no-action", actions, guard, before, why: limit ?? "no sensitive action is reached from the handler through calls the analysis resolves", evidence };
    }
    if (guard) return { ...base, verdict: "guarded", actions, guard, before, why: guard.how, evidence };
    const unclassified = before.filter((item) => item.is === "unclassified");
    if (unclassified.length) {
      return { ...base, verdict: "needs_review", actions, guard, before, why: `no known guard runs first, and ${unclassified.map((item) => `\`${item.label}\``).join(", ")} run before the handler without a model that says what they do`, evidence };
    }
    const unmodeled = await unmodeledAuthCall(entry.fn, options, firstInHandler);
    if (unmodeled) {
      return { ...base, verdict: "needs_review", actions, guard, before, why: `no known guard runs first, and the handler calls \`${unmodeled}\`, an auth library no model covers, before the action`, evidence };
    }
    return { ...base, verdict: "unguarded", actions, guard, before, why: `reaches ${actions[0]!.kind} (${actions[0]!.library}.${actions[0]!.api}) and nothing that runs before it, or in it, is a guard`, evidence };
  }

  return {
    /** Each entry point with the sensitive actions it reaches and the guard that runs first, if any. */
    async reach(entries: readonly EntryPointHit[], options: ReachOptions): Promise<Reach[]> {
      const out: Reach[] = [];
      for (const entry of entries) out.push(await reachOf(entry, options));
      return out;
    },
    /**
     * One record per route: an entry point seen through several apps (a router file and the app
     * that mounts it) keeps the view with the most before it.
     */
    merge(reaches: readonly Reach[]): Reach[] {
      const best = new Map<string, Reach>();
      for (const reach of reaches) {
        const key = `${reach.file}:${reach.line}:${reach.entry.method ?? ""}`;
        const current = best.get(key);
        if (!current || reach.before.length > current.before.length || (reach.before.length === current.before.length && (reach.entry.path ?? "").length > (current.entry.path ?? "").length)) best.set(key, reach);
      }
      return [...best.values()].sort(facts.byPlace);
    },
    sensitive: SENSITIVE,
  };
}

export default authReach;
