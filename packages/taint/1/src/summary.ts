import type { SgNode } from "codemod/ast-grep";
import { crawl } from "codemod/semantic";
import { type ApiContext, securityFacts } from "@codemod-models/security-facts-1";

/** A call a parameter's value passes through on its way to the return value. */
export interface CallOnPath {
  call: SgNode;
  /** The argument of `call` that carries the parameter's value (the receiver is `-1`). */
  arg: number;
  /** The nodes after the call, toward the returned value: what the result is joined to on the way. */
  after: SgNode[];
}

/** An `if (condition)` that reads the parameter (or a value made from it) and leaves the function early. */
export interface EarlyExit {
  condition: SgNode;
  exit: "throw" | "return";
}

/** What one parameter does inside its function. Facts only: no call here is called a sanitizer. */
export interface ParamSummary {
  index: number;
  name: string;
  /** Whether the parameter reaches the returned value from every `return`, from some, or from none. */
  reaches: "all" | "some" | "none";
  /** Calls on every path from the parameter to the return: take one out and the parameter no longer reaches it. */
  every: CallOnPath[];
  /** Calls on some paths only. */
  some: CallOnPath[];
  /** Tests that can end the function before a return the parameter reaches. */
  tests: EarlyExit[];
  /** Calls inside the function that receive a value made from the parameter, and at which argument. */
  inner: { call: SgNode; arg: number }[];
}

/** A function's summary: one entry per plain parameter (a destructured parameter has none). */
export interface FnSummary {
  fn: SgNode;
  name: string;
  params: ParamSummary[];
}

const FN_KINDS = new Set(["function_declaration", "function_expression", "function", "arrow_function", "method_definition", "generator_function_declaration"]);
const isCall = (node: SgNode | null | undefined): node is SgNode => node?.kind() === "call_expression" || node?.kind() === "new_expression";

/** Summaries are facts about the code, the same for every sink: one per function for the whole run. */
const cache = new Map<string, Promise<FnSummary>>();

/**
 * Per-function flow summaries over the 2.1 dataflow, built once per function and cached. A summary records,
 * per parameter: whether it reaches the return value, the calls on every path and on some paths to it,
 * the early-exit tests that read it, and the calls it reaches inside. It decides nothing: the taint step
 * reads the calls against library models (and against the summaries of the repository's own functions,
 * which is how two helpers deep compose).
 *
 * The prototype of `dataflow(lang).summary(fn)` (see `docs/security-models/FLOW-SUMMARY.md`). Limits: the
 * paths are dataflow paths, not control flow, so "every path" means every dataflow route from the parameter
 * to a returned value; a test is an `if` whose branch is a `throw` or a `return`, read syntactically.
 */
export function flowSummaries(ctx: ApiContext) {
  const { unwrap, named, args, enclosingFn } = securityFacts().syntax;
  const sources = [ctx.lookups.flow.sources];
  const limits = { maxDepth: 40, maxSteps: 4_000 };

  /** The function a call runs, when it is one of the repository's own: where its returned values are. */
  const calleeOf = (call: SgNode): SgNode | null => {
    for (const edge of ctx.lookups.flow.returns.get(call) ?? []) {
      const fn = FN_KINDS.has(edge.node.kind()) ? edge.node : enclosingFn(edge.node);
      if (fn) return fn;
    }
    return null;
  };

  /** The values a function returns: an arrow's expression body, else each `return`'s argument in the function itself. */
  const returnedValues = (fn: SgNode): SgNode[] => {
    const body = fn.field("body");
    if (body && body.kind() !== "statement_block") return [body];
    return fn.findAll({ rule: { kind: "return_statement" } }).filter((ret) => enclosingFn(ret)?.equals(fn)).map((ret) => named(ret)[0]).filter((value): value is SgNode => !!value);
  };

  const paramNodes = (fn: SgNode): (SgNode | null)[] => {
    const params = fn.field("parameter") ? [fn.field("parameter")!] : named(fn.field("parameters"));
    return params.map((param) => {
      if (param.kind() === "identifier") return param;
      const pattern = param.field("pattern") ?? param.field("left");
      return pattern?.kind() === "identifier" ? pattern : null;
    });
  };

  const reachedParam = (map: Awaited<ReturnType<typeof crawl>>, param: SgNode, avoid?: SgNode): boolean => {
    for (const [node] of map) {
      if (node.key() !== param.key()) continue;
      if (!avoid) return true;
      let ok = true;
      for (let current: SgNode | undefined = node; current; current = map.get(current)?.from) if (current.key() === avoid.key()) ok = false;
      if (ok) return true;
    }
    return false;
  };

  const tryCrawl = async (starts: SgNode[], stopAt: SgNode[]) => {
    try {
      return await crawl(sources, starts, { ...limits, stopAt });
    } catch {
      return null;
    }
  };

  /** Which argument of `call` holds `node` (`-1` for the receiver of a method call), or null. */
  const argOf = (call: SgNode, node: SgNode): number | null => {
    const start = node.range().start.index;
    const end = node.range().end.index;
    const within = (outer: SgNode) => outer.range().start.index <= start && end <= outer.range().end.index;
    const index = args(call).findIndex((arg) => within(arg));
    if (index >= 0) return index;
    const fn = unwrap(call.field("function"));
    const object = fn?.kind() === "member_expression" ? fn.field("object") : null;
    return object && within(object) ? -1 : null;
  };

  /** The calls on every path and on some paths from `param` to any of `targets` (values inside the function). */
  const routes = async (param: SgNode, targets: SgNode[], stops: SgNode[]): Promise<{ reached: boolean; every: CallOnPath[]; some: CallOnPath[] }> => {
    const all = await tryCrawl(targets, stops);
    const out = { reached: !!all && reachedParam(all, param), every: [] as CallOnPath[], some: [] as CallOnPath[] };
    if (!out.reached || !all) return out;
    for (const [node] of all) {
      const call = unwrap(node);
      if (!isCall(call) || !node.equals(call)) continue;
      const from = await tryCrawl([call], stops);
      if (!from || !reachedParam(from, param)) continue;
      let path: SgNode[] = [];
      for (let current: SgNode | undefined = node; current; current = all.get(current)?.from) path.push(current);
      path = path.slice(1);
      let carrier: SgNode | null = null;
      for (const [reached] of from) if (reached.key() !== call.key() && from.get(reached)?.from.key() === call.key()) carrier = reached;
      const on: CallOnPath = { call, arg: carrier ? argOf(call, carrier) ?? 0 : 0, after: path };
      const without = await tryCrawl(targets, [...stops, call]);
      const still = without ? reachedParam(without, param, call) : true;
      (still ? out.some : out.every).push(on);
    }
    return out;
  };

  /** The calls between a parameter and a value inside the function (a sink's argument): the same facts as toward the return. */
  const toward = async (fn: SgNode, index: number, target: SgNode) => {
    const params = paramNodes(fn);
    const param = params[index];
    if (!param) return { reached: false, every: [], some: [] };
    return routes(param, [target], params.filter((candidate): candidate is SgNode => !!candidate));
  };

  const build = async (fn: SgNode): Promise<FnSummary> => {
    const name = fn.field("name")?.text() ?? fn.parent()?.field("name")?.text() ?? "<function>";
    const params = paramNodes(fn);
    const stops = params.filter((param): param is SgNode => !!param);
    const returns = returnedValues(fn);
    const out: FnSummary = { fn, name, params: [] };
    if (returns.length === 0 && stops.length === 0) return out;
    const perReturn = await Promise.all(returns.map((value) => tryCrawl([value], stops)));
    const all = await tryCrawl(returns, stops);
    for (const [index, param] of params.entries()) {
      if (!param) continue;
      const summary: ParamSummary = { index, name: param.text(), reaches: "none", every: [], some: [], tests: [], inner: [] };
      out.params.push(summary);
      const hits = perReturn.filter((map) => map && reachedParam(map, param)).length;
      summary.reaches = hits === 0 ? "none" : hits === returns.length ? "all" : "some";
      const derived = new Set<string>([param.text()]);
      for (const decl of fn.findAll({ rule: { kind: "variable_declarator" } })) {
        const value = decl.field("value");
        const target = decl.field("name");
        if (!value || target?.kind() !== "identifier" || !enclosingFn(decl)?.equals(fn)) continue;
        const map = await tryCrawl([value], stops);
        if (map && reachedParam(map, param)) derived.add(target.text());
      }
      if (summary.reaches !== "none" && all) {
        const found = await routes(param, returns, stops);
        summary.every = found.every;
        summary.some = found.some;
      }
      const lastReturn = Math.max(...returns.map((value) => value.range().start.index), -1);
      for (const branch of fn.findAll({ rule: { kind: "if_statement" } })) {
        if (!enclosingFn(branch)?.equals(fn)) continue;
        const condition = branch.field("condition");
        if (!condition || branch.range().start.index > lastReturn) continue;
        if (!condition.findAll({ rule: { kind: "identifier" } }).some((id) => derived.has(id.text()))) continue;
        const consequence = branch.field("consequence");
        const first = consequence?.kind() === "statement_block" ? named(consequence)[0] : consequence;
        const exit = first?.kind() === "throw_statement" ? "throw" : first?.kind() === "return_statement" ? "return" : null;
        if (exit) summary.tests.push({ condition, exit });
      }
      for (const call of fn.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
        for (const [position, arg] of args(call).entries()) {
          if (!arg.findAll({ rule: { kind: "identifier" } }).some((id) => derived.has(id.text())) && !(arg.kind() === "identifier" && derived.has(arg.text()))) continue;
          const map = await tryCrawl([arg], stops);
          if (map && reachedParam(map, param)) summary.inner.push({ call, arg: position });
        }
      }
    }
    return out;
  };

  return {
    calleeOf,
    argOf,
    toward,
    /** The summary of a function, built once and cached. */
    of(fn: SgNode): Promise<FnSummary> {
      const key = fn.key();
      let summary = cache.get(key);
      if (!summary) cache.set(key, (summary = build(fn)));
      return summary;
    },
  };
}
