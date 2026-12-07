/**
 * Local crypto wrappers: a function or method of the repository that calls a modeled crypto API.
 * A parameter that reaches that call makes each call site a finding. So does a body that holds the
 * sink itself (the key is read inside, not passed in): `callGraph(lang).callers` of that function
 * are the findings. Linked to the library call inside. Capped at 2 wrappers.
 *
 * No repo names. The report layer (`applyWrappers`) turns these records into findings.
 */
import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl } from "codemod/semantic";
import { JWA } from "@codemod-models/crypto-inventory-1";
import { type ApiContext, type CryptoOp, securityFacts } from "@codemod-models/security-facts-1";
import { type WrapperLink, type WrapperSite } from "./report.ts";

/** Wrapper functions between a call site and the library call, inclusive. */
const MAX_DEPTH = 2;
const FN_KINDS = new Set(["function_declaration", "function_expression", "function", "arrow_function", "method_definition", "generator_function_declaration"]);

interface Inner {
  file: string;
  line: number;
  api: string;
}

/** One parameter of a wrapper, and the library call it reaches. */
interface Forward {
  param: number;
  /** The parameter reaches the algorithm (or options) argument, so a literal at the call site can name it. */
  algorithm: boolean;
  chain: WrapperLink[];
  inner: Inner;
  /** The sink is in the body. No parameter carries the key, so callers of the function are the findings. */
  body?: boolean;
}

function knownAlgorithm(value: string): WrapperSite["resolved"] {
  const hit = JWA[value] ?? Object.entries(JWA).find(([key]) => key.toLowerCase() === value.toLowerCase())?.[1];
  if (!hit || hit === "symmetric" || typeof hit === "string") return null;
  return { family: hit.family, algorithm: hit.algorithm, parameters: hit.parameters ?? null, key_bits: hit.key_bits ?? null };
}

/**
 * Call sites in this file of the repository's own crypto wrappers. `uses` are the classified
 * library calls in this file (the inner call's family is joined back by file:line in the report).
 */
export async function wrapperSites(root: SgNode, ctx: ApiContext, uses: readonly { file: string; line: number; api: string }[] = []): Promise<WrapperSite[]> {
  const facts = securityFacts();
  const { loc, ident, args, named, unwrap, enclosingFn, strVal, optionValue } = facts.syntax;
  const definition = ctx.lookups.definition;
  const limits = { maxDepth: 40, maxSteps: 4_000 };
  const cache = new Map<string, Promise<Forward[]>>();

  const fnName = (fn: SgNode): string => {
    const own = ident(fn.field("name")?.text());
    const body = fn.parent();
    const klass = body?.parent();
    const className = klass && (klass.kind() === "class_declaration" || klass.kind() === "class") ? ident(klass.field("name")?.text()) : null;
    if (className && own) return `${className}.${own}`;
    if (own) return own;
    if (body?.kind() === "variable_declarator") return ident(body.field("name")?.text()) ?? "<anonymous>";
    return "<anonymous>";
  };

  const linkOf = (fn: SgNode): WrapperLink => ({ name: fnName(fn), ...loc(fn) });

  const paramNodes = (fn: SgNode): (SgNode | null)[] => {
    const params = fn.field("parameter") ? [fn.field("parameter")!] : named(fn.field("parameters"));
    return params.map((param) => {
      if (param.kind() === "identifier") return param;
      const pattern = param.field("pattern") ?? param.field("left");
      return pattern?.kind() === "identifier" ? pattern : null;
    });
  };

  /**
   * The function a definition edge names. A binding that is not itself a function (a destructured
   * helper, a parameter, an import specifier) is not one: `enclosingFn` of that binding is the
   * caller, and treating it as the callee stamps the caller's inner crypto call on every sibling.
   */
  const fnDefined = (node: SgNode): SgNode | null => {
    if (FN_KINDS.has(String(node.kind()))) return node;
    const parent = node.parent();
    if (parent && FN_KINDS.has(String(parent.kind())) && parent.field("name")?.equals(node)) return parent;
    const declarator = node.kind() === "variable_declarator" ? node : parent?.kind() === "variable_declarator" && parent.field("name")?.equals(node) ? parent : null;
    const value = declarator ? unwrap(declarator.field("value")) : null;
    return value && FN_KINDS.has(String(value.kind())) ? value : null;
  };

  const calleeOf = (call: SgNode): SgNode | null => {
    const caller = enclosingFn(call);
    for (const edge of ctx.lookups.flow.returns.get(call) ?? []) {
      const fn = FN_KINDS.has(String(edge.node.kind())) ? edge.node : enclosingFn(edge.node);
      // A return-flow edge inside the caller is the call's own result, not the callee.
      if (!fn || !FN_KINDS.has(String(fn.kind())) || (caller && fn.equals(caller))) continue;
      return fn;
    }
    const fnNode = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
    const target = fnNode?.kind() === "member_expression" ? fnNode.field("property") : fnNode;
    if (!target) return null;
    for (const edge of definition.get(target) ?? []) {
      const fn = fnDefined(edge.node);
      if (fn && !(caller && fn.equals(caller))) return fn;
    }
    return null;
  };

  const reachedParams = async (starts: SgNode[], params: (SgNode | null)[]): Promise<Set<number>> => {
    const nodes = starts.filter((node) => node);
    const found = new Set<number>();
    params.forEach((param, index) => {
      if (param && nodes.some((node) => node.key() === param.key())) found.add(index);
    });
    if (!nodes.length) return found;
    let map: Awaited<ReturnType<typeof crawl>> | null = null;
    try {
      map = await crawl([ctx.lookups.flow.sources], nodes, { ...limits, stopAt: params.filter((param): param is SgNode => !!param) });
    } catch {
      return found;
    }
    params.forEach((param, index) => {
      if (!param) return;
      for (const [node] of map!) if (node.key() === param.key()) found.add(index);
    });
    return found;
  };

  const algorithmNodes = (call: SgNode, op: CryptoOp): SgNode[] => {
    const out: SgNode[] = [];
    for (const rule of op.algorithm ?? []) {
      if (!("from" in rule)) continue;
      const node = facts.argNode(call, rule.from, definition);
      if (node) out.push(node);
    }
    if (op.curve !== undefined) {
      const node = facts.argNode(call, op.curve, definition);
      if (node) out.push(node);
    }
    if (op.keySize !== undefined) {
      const node = facts.argNode(call, op.keySize, definition);
      if (node) out.push(node);
    }
    if (op.key !== undefined) {
      const node = facts.argNode(call, op.key, definition);
      if (node) out.push(node);
    }
    return out;
  };

  /**
   * The node, an object literal's properties, and (through `definition`) the local it was copied
   * from. So `const header = { alg }; f(header)` still sees the parameter `alg`.
   */
  const expand = (node: SgNode | null | undefined, out: SgNode[], seen: Set<string>) => {
    const value = unwrap(node);
    if (!value || seen.has(value.key())) return;
    seen.add(value.key());
    out.push(value);
    if (value.kind() === "variable_declarator") expand(value.field("value"), out, seen);
    if (value.kind() === "object") for (const prop of named(value)) expand(prop.field("value") ?? prop, out, seen);
    if (value.kind() === "identifier" || value.kind() === "shorthand_property_identifier" || value.kind() === "shorthand_property_identifier_pattern") {
      for (const edge of definition.get(value) ?? []) expand(edge.node, out, seen);
    }
  };
  /** Arguments of the call, plus a chained `setProtectedHeader(...)` (jose), followed to parameters. */
  const carried = (call: SgNode): SgNode[] => {
    const out: SgNode[] = [];
    const seen = new Set<string>();
    for (const arg of args(call)) expand(arg, out, seen);
    const header = facts.syntax.chainCalls(call, "setProtectedHeader").call;
    if (header) for (const arg of args(header)) expand(arg, out, seen);
    return out;
  };

  const opOf = async (call: SgNode): Promise<{ op: CryptoOp; api: string } | null> => {
    const ref = await facts.apiOfCall(call, ctx);
    if (!ref) return null;
    const op = ref.library.crypto?.find((fact) => facts.apiMatches(fact.api, ref.api));
    if (!op || op.scope === "symmetric") return null;
    return { op, api: `${ref.library.library.name}.${ref.api}` };
  };

  const summarize = (fn: SgNode, depth: number, visiting: Set<string>): Promise<Forward[]> => {
    const key = fn.key();
    const cached = cache.get(key);
    if (cached && depth === 0) return cached;
    const run = (async (): Promise<Forward[]> => {
      if (depth >= MAX_DEPTH || visiting.has(key)) return [];
      visiting.add(key);
      const found: Forward[] = [];
      const params = paramNodes(fn);
      const here = linkOf(fn);
      try {
        for (const call of fn.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
          if (enclosingFn(call)?.key() !== key) continue;
          const modeled = await opOf(call);
          if (modeled) {
            const algStarts: SgNode[] = [];
            const algSeen = new Set<string>();
            for (const node of algorithmNodes(call, modeled.op)) expand(node, algStarts, algSeen);
            const alg = await reachedParams(algStarts, params);
            const any = await reachedParams(carried(call), params);
            // Payload alone does not make a wrapper: the caller is not choosing the algorithm or the key.
            const payload = typeof modeled.op.payload === "number" ? modeled.op.payload : null;
            const qualifying = [...new Set([...alg, ...any])].filter((index) => alg.has(index) || index !== payload);
            const at = loc(call);
            const known = uses.find((use) => use.file === at.file && use.line === at.line);
            const inner = { file: at.file, line: at.line, api: known?.api ?? modeled.api };
            if (qualifying.length) {
              for (const index of qualifying) found.push({ param: index, algorithm: alg.has(index), chain: [here], inner });
            } else {
              // Payload alone is not a choice. The body still holds the sink (the key was read here).
              found.push({ param: -1, algorithm: false, chain: [here], inner, body: true });
            }
            continue;
          }
          const callee = calleeOf(call);
          if (!callee || callee.key() === key) continue;
          const deeper = await summarize(callee, depth + 1, visiting);
          if (!deeper.length) continue;
          const callArgs = args(call);
          for (const forward of deeper) {
            if (forward.body) continue;
            const value = callArgs[forward.param];
            if (!value) continue;
            const hit = await reachedParams([unwrap(value) ?? value], params);
            for (const index of hit) {
              found.push({ param: index, algorithm: forward.algorithm, chain: [here, ...forward.chain].slice(0, MAX_DEPTH), inner: forward.inner });
            }
          }
        }
      } catch {
        /* one function that the lookups cannot read is not a wrapper */
      }
      visiting.delete(key);
      return found;
    })();
    if (depth === 0) cache.set(key, run);
    return run;
  };

  const literalOf = async (node: SgNode | null | undefined): Promise<string | null> => {
    const value = unwrap(node);
    if (!value) return null;
    const direct = strVal(value) ?? strVal(optionValue(value, "algorithm", definition)) ?? strVal(optionValue(value, "alg", definition));
    if (direct) return direct;
    try {
      const trace = await facts.traceValue(value, ctx.lookups);
      if ((trace.status === "literal" || trace.status === "dataflow") && trace.values.length === 1) return trace.values[0] ?? null;
    } catch {
      return null;
    }
    return null;
  };

  const sites: WrapperSite[] = [];
  let callers: { get(node: SgNode): ReadonlyArray<{ site?: SgNode }> | undefined } | null = null;
  try {
    callers = callGraph(ctx.lookups.language).callers;
  } catch {
    callers = null;
  }
  /** A wrapper that something outside a wrapper calls. Its inner call is the chain, not a second use. */
  const hasExternalCaller = async (fn: SgNode): Promise<boolean> => {
    const edges = callers?.get(fn) ?? [];
    if (!edges.length) return false;
    for (const edge of edges) {
      const site = edge.site;
      if (!site) return true;
      const parent = enclosingFn(site);
      if (!parent || !(await summarize(parent, 0, new Set())).length) return true;
    }
    return false;
  };
  try {
    const calls = root.findAll({ rule: { kind: "call_expression" } });
    const hits: { call: SgNode; callee: SgNode; forwards: Forward[] }[] = [];
    for (const call of calls) {
      const callee = calleeOf(call);
      if (!callee) continue;
      const forwards = await summarize(callee, 0, new Set());
      if (forwards.length) hits.push({ call, callee, forwards });
    }
    for (const hit of hits) {
      const parent = enclosingFn(hit.call);
      const parentIsWrapper = !!parent && (await summarize(parent, 0, new Set())).length > 0;
      if (parentIsWrapper && (await hasExternalCaller(parent))) continue;
      const at = loc(hit.call);
      const best = new Map<string, Forward>();
      for (const forward of hit.forwards) {
        const id = `${forward.inner.file}:${forward.inner.line}`;
        const prev = best.get(id);
        if (!prev || (forward.algorithm && !prev.algorithm)) best.set(id, forward);
      }
      for (const forward of best.values()) {
        const literal = forward.algorithm && forward.param >= 0 ? await literalOf(args(hit.call)[forward.param]) : null;
        sites.push({ file: at.file, line: at.line, chain: forward.chain, inner: forward.inner, resolved: literal ? knownAlgorithm(literal) : null });
      }
    }
    // A wrapper whose body holds the sink: its callers are the findings, including ones in other files.
    const seen = new Set(sites.map((site) => `${site.file}:${site.line}:${site.inner.file}:${site.inner.line}`));
    const held = new Map<string, { fn: SgNode; forwards: Forward[] }>();
    for (const call of calls) {
      const callee = calleeOf(call);
      if (!callee || held.has(callee.key())) continue;
      const forwards = (await summarize(callee, 0, new Set())).filter((forward) => forward.body);
      if (forwards.length) held.set(callee.key(), { fn: callee, forwards });
    }
    for (const { fn, forwards } of held.values()) {
      for (const edge of callers?.get(fn) ?? []) {
        const site = edge.site;
        if (!site) continue;
        const parent = enclosingFn(site);
        if (parent && (await summarize(parent, 0, new Set())).some((forward) => !forward.body) && (await hasExternalCaller(parent))) continue;
        const at = loc(site);
        for (const forward of forwards) {
          const key = `${at.file}:${at.line}:${forward.inner.file}:${forward.inner.line}`;
          if (seen.has(key)) continue;
          seen.add(key);
          sites.push({ file: at.file, line: at.line, chain: forward.chain, inner: forward.inner, resolved: null });
        }
      }
    }
  } catch {
    return sites;
  }
  return sites;
}
