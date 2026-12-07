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

/** The library call inside a wrapper, with the parameter that reaches it (if any). */
interface Forward {
  /** -1 when the wrapper supplies the relevant arguments itself. */
  param: number;
  /** Option path in this parameter that selects the algorithm; [] selects the argument itself. */
  algorithm?: readonly string[];
  chain: WrapperLink[];
  inner: Inner;
  /** An algorithm supplied by an intermediate wrapper. */
  resolved?: WrapperSite["resolved"];
}

function knownAlgorithm(value: string): WrapperSite["resolved"] {
  const hit = JWA[value] ?? Object.entries(JWA).find(([key]) => key.toLowerCase() === value.toLowerCase())?.[1];
  if (!hit || hit === "symmetric" || typeof hit === "string") return null;
  return { family: hit.family, algorithm: hit.algorithm, parameters: hit.parameters ?? null, key_bits: hit.key_bits ?? null };
}

/**
 * Call sites of the repository's own crypto wrappers. `uses` are the classified library calls
 * in this file; their callers can also be in other files.
 */
export async function wrapperSites(root: SgNode, ctx: ApiContext, uses: readonly Inner[] = []): Promise<WrapperSite[]> {
  const facts = securityFacts();
  const { loc, ident, args, named, unwrap, enclosingFn, strVal, optionValue, constValue } = facts.syntax;
  const definition = ctx.lookups.definition;
  const limits = { maxDepth: 40, maxSteps: 4_000 };
  const cache = new Map<string, Promise<Forward[]>>();
  let graph: ReturnType<typeof callGraph> | undefined;
  try {
    graph = callGraph(ctx.lookups.language);
  } catch {
    // Return flow and definitions can still resolve individual calls.
  }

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

  // Stop at a dynamic options object and carry the unread part of the path to its caller.
  const project = (value: SgNode | null | undefined, path: readonly string[]) => {
    let node = unwrap(value);
    for (let i = 0; node && i < path.length; i++) {
      const next = optionValue(node, path[i]!, definition);
      if (!next) return constValue(node, definition) ? null : { node, path: path.slice(i) };
      node = unwrap(next);
    }
    return node ? { node, path: [] as readonly string[] } : null;
  };

  const algorithmNodes = (call: SgNode, op: CryptoOp) => {
    const out: { node: SgNode; path: readonly string[] }[] = [];
    for (const rule of op.algorithm ?? []) {
      if (!("from" in rule)) continue;
      const from = rule.from;
      const source = typeof from === "object" && "chain" in from ? facts.syntax.chainCalls(call, from.chain).call : call;
      if (!source) continue;
      const option = typeof from === "object" ? from.option : undefined;
      const input = project(args(source)[typeof from === "number" ? from : from.arg], typeof option === "string" ? [option] : option ?? []);
      if (input) out.push(input);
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
  const carried = (call: SgNode, op: CryptoOp): SgNode[] => {
    const out: SgNode[] = [];
    const seen = new Set<string>();
    for (const [index, arg] of args(call).entries()) {
      // Compare the payload's index at the library call, not at the wrapper.
      if (index !== op.payload) expand(arg, out, seen);
    }
    for (const input of [op.key, op.keySize, op.curve]) {
      if (input !== undefined) expand(facts.argNode(call, input, definition), out, seen);
    }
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

  const literalOf = async (node: SgNode | null | undefined): Promise<string | null> => {
    const value = unwrap(node);
    if (!value) return null;
    const direct = strVal(value);
    if (direct) return direct;
    try {
      const trace = await facts.traceValue(value, ctx.lookups);
      if ((trace.status === "literal" || trace.status === "dataflow") && trace.values.length === 1) return trace.values[0] ?? null;
    } catch {
      return null;
    }
    return null;
  };

  const resolveAlgorithm = async (value: SgNode | undefined, path: readonly string[]): Promise<WrapperSite["resolved"]> => {
    const input = project(value, path);
    const literal = input && !input.path.length ? await literalOf(input.node) : null;
    return literal ? knownAlgorithm(literal) : null;
  };

  const extend = async (forward: Forward, call: SgNode, params: (SgNode | null)[], here: WrapperLink): Promise<Forward[]> => {
    const chain = [here, ...forward.chain];
    const value = args(call)[forward.param];
    const input = project(value, forward.algorithm ?? []);
    if (input) {
      const starts: SgNode[] = [];
      expand(input.node, starts, new Set());
      const hit = await reachedParams(starts, params);
      if (hit.size) return [...hit].map((param) => ({ ...forward, param, chain, algorithm: forward.algorithm && input.path }));
    }
    const resolved = forward.algorithm ? await resolveAlgorithm(value, forward.algorithm) : forward.resolved;
    return [{ chain, inner: forward.inner, param: -1, resolved }];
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
            const inner = { ...loc(call), api: modeled.api };
            const carriedParams = await reachedParams(carried(call, modeled.op), params);
            let forwarded = carriedParams.size > 0;
            for (const { node, path } of algorithmNodes(call, modeled.op)) {
              const starts: SgNode[] = [];
              expand(node, starts, new Set());
              for (const param of await reachedParams(starts, params)) {
                found.push({ param, algorithm: path, chain: [here], inner });
                carriedParams.delete(param);
                forwarded = true;
              }
            }
            for (const param of carriedParams) found.push({ param, chain: [here], inner });
            if (!forwarded) found.push({ param: -1, chain: [here], inner });
            continue;
          }
          const callee = calleeOf(call);
          if (!callee || callee.key() === key) continue;
          const deeper = await summarize(callee, depth + 1, visiting);
          if (!deeper.length) continue;
          for (const forward of deeper) {
            found.push(...await extend(forward, call, params, here));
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

  const sites = new Map<string, WrapperSite>();
  const innerId = (inner: Inner) => `${inner.file}:${inner.line}:${inner.api}`;
  const record = async (call: SgNode, forward: Forward) => {
    const at = loc(call);
    const key = `${at.file}:${at.line}:${innerId(forward.inner)}`;
    if (sites.get(key)?.resolved) return;
    const resolved = forward.algorithm ? await resolveAlgorithm(args(call)[forward.param], forward.algorithm) : forward.resolved ?? null;
    if (!sites.has(key) || resolved) sites.set(key, { file: at.file, line: at.line, chain: forward.chain, inner: forward.inner, resolved });
  };
  const callersByFn = new Map<string, SgNode[]>();
  const callerSites = (fn: SgNode): SgNode[] => {
    const key = fn.key();
    let sites = callersByFn.get(key);
    if (!sites) {
      try {
        sites = (graph?.callers.get(fn) ?? []).map(({ site }) => site)
          .filter((site) => site && !enclosingFn(site)?.equals(fn));
      } catch {
        sites = [];
      }
      callersByFn.set(key, sites);
    }
    return sites;
  };
  const recordCall = async (call: SgNode, callee: SgNode, forwards: readonly Forward[]) => {
    if (!forwards.length) return;
    const parent = enclosingFn(call);
    const outer = parent && forwards.some(({ chain }) => chain.length < MAX_DEPTH)
      ? callerSites(parent).filter((site) => !enclosingFn(site)?.equals(callee))
      : [];
    for (const forward of forwards) {
      if (!parent || !outer.length || forward.chain.length >= MAX_DEPTH) {
        await record(call, forward);
      } else {
        for (const next of await extend(forward, call, paramNodes(parent), linkOf(parent))) {
          for (const site of outer) await record(site, next);
        }
      }
    }
  };
  try {
    const calls = root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } });
    // Start at observed sinks. Unlike resolving calls one by one, this can find a caller
    // in another file even when there is no return-flow or definition edge for that call.
    const useLines = new Set(uses.map(({ line }) => line));
    const seeds = new Map<string, SgNode>();
    for (const call of calls) {
      if (!useLines.has(call.range().start.line + 1)) continue;
      const fn = enclosingFn(call);
      if (fn && !seeds.has(fn.key())) seeds.set(fn.key(), fn);
    }
    for (const fn of seeds.values()) {
      const callers = callerSites(fn);
      if (!callers.length) continue;
      const direct = (await summarize(fn, 0, new Set())).filter(({ chain }) => chain.length === 1);
      for (const site of callers) await recordCall(site, fn, direct);
    }
    for (const call of calls) {
      const callee = calleeOf(call);
      if (callee) await recordCall(call, callee, await summarize(callee, 0, new Set()));
    }
  } catch {
    // Keep the sites found before an unsupported lookup.
  }
  return [...sites.values()];
}
