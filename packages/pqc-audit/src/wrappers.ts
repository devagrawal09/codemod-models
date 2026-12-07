/**
 * Local crypto wrappers: a function or method of the repository that calls a modeled crypto API.
 * A parameter that reaches that call makes each call site a finding. So does a body that holds the
 * sink itself (the key is read inside, not passed in): `callGraph(lang).callers` of that function
 * are the findings. Linked to the library call inside. Capped at 2 wrappers.
 *
 * No repo names. The report layer (`applyWrappers`) turns these records into findings.
 */
import type { SgNode } from "codemod/ast-grep";
import { callGraph, symbols } from "codemod/semantic";
import { JWA, KEY_TYPES, WEBCRYPTO } from "@codemod-models/crypto-inventory-1";
import { type ApiContext, type Arg, type AssetTable, type CryptoOp, type Vocabulary, securityFacts } from "@codemod-models/security-facts-1";
import { type WrapperLink, type WrapperScope, type WrapperSite } from "./report.ts";

/** Wrapper functions between a call site and the library call, inclusive. */
const MAX_DEPTH = 2;
const FN_KINDS = new Set(["function_declaration", "function_expression", "function", "arrow_function", "method_definition", "generator_function_declaration"]);

interface Inner {
  file: string;
  line: number;
  api: string;
}

type Role = { kind: "key" } | { kind: "algorithm"; names: Vocabulary; list?: true };
interface Input {
  param: number;
  path: readonly string[];
  role: Role;
}
interface Evidence {
  scope: WrapperScope;
  resolved: WrapperSite["resolved"];
  /** A known mixture or nonliteral member of an allow-list is not a single-family proof. */
  mixed?: true;
  /** A public-key maker may support quantum-vulnerable and post-quantum keys. */
  asymmetric?: true;
}
interface Forward {
  sources: { role: Role; input?: Input; evidence: Evidence }[];
  chain: WrapperLink[];
  inner: Inner;
}

const unknown: Evidence = { scope: "unknown", resolved: null };
const symmetric: Evidence = { scope: "symmetric-safe", resolved: null };
const publicKey: Evidence = { scope: "quantum-vulnerable", resolved: null };
const asymmetricKey: Evidence = { ...unknown, asymmetric: true };
const mixed: Evidence = { ...unknown, mixed: true };

function tableOf(names: Vocabulary): AssetTable {
  return typeof names !== "string" ? names : names === "jwa" ? JWA : names === "node-key-type" ? KEY_TYPES : names === "webcrypto" ? WEBCRYPTO : {};
}

function algorithmEvidence(value: string, names: Vocabulary): Evidence {
  const table = tableOf(names);
  const hit = Object.entries(table).find(([key]) => key.toLowerCase() === value.toLowerCase())?.[1];
  if (hit === "symmetric") return symmetric;
  if (!hit || /^(?:unknown|hybrid)$/.test(hit.family)) return unknown;
  if (/^(?:ML-KEM|ML-DSA|SLH-DSA|FN-DSA|LMS-XMSS|NTRU-Prime|HQC|Classic-McEliece|OQS)$/.test(hit.family)) return asymmetricKey;
  return { scope: "quantum-vulnerable", resolved: { family: hit.family, algorithm: hit.algorithm, parameters: hit.parameters ?? null, key_bits: hit.key_bits ?? null } };
}

function combine(evidence: readonly Evidence[]): Evidence {
  if (evidence.some((item) => item.mixed)) return mixed;
  const safe = evidence.some((item) => item.scope === "symmetric-safe");
  const vulnerable = evidence.filter((item) => item.scope === "quantum-vulnerable");
  if (safe && (vulnerable.length || evidence.some((item) => item.asymmetric))) return mixed;
  if (safe) return symmetric;
  if (!vulnerable.length) return evidence.some((item) => item.asymmetric) ? asymmetricKey : unknown;
  const assets = vulnerable.flatMap(({ resolved }) => resolved ? [resolved] : []);
  return assets.length && assets.every((asset) => JSON.stringify(asset) === JSON.stringify(assets[0])) ? { ...publicKey, resolved: assets[0]! } : publicKey;
}

/**
 * Call sites of the repository's own crypto wrappers. `uses` are the classified library calls
 * in this file; their callers can also be in other files.
 */
export async function wrapperSites(root: SgNode, ctx: ApiContext, uses: readonly Inner[] = []): Promise<WrapperSite[]> {
  const facts = securityFacts();
  const { loc, ident, args, named, unwrap, enclosingFn, strVal, constValue } = facts.syntax;
  const definition = ctx.lookups.definition;
  if (!uses.length) return [];
  const graph = callGraph(ctx.lookups.language);
  const references = symbols(ctx.lookups.language).references;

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

  const constDeclaration = (node: SgNode): SgNode | null => {
    if (node.kind() !== "identifier" && node.kind() !== "shorthand_property_identifier") return null;
    const declared = definition.get(node)?.[0]?.node;
    const binding = declared && [declared, ...declared.ancestors()].find((candidate) => candidate.kind() === "variable_declarator");
    return binding?.field("name")?.kind() === "identifier" && /^const\b/.test(binding.parent()?.text() ?? "") ? binding : null;
  };
  const initializer = (node: SgNode) => unwrap(constDeclaration(node)?.field("value"));

  // const freezes the binding, not an array or object's contents. Read a
  // container initializer only through a single local use (including an alias).
  const literalContainer = (node: SgNode, depth = 0): SgNode | null => {
    if (node.kind() === "object" || node.kind() === "array") return node;
    if (depth > 6) return null;
    const binding = constDeclaration(node);
    const name = binding?.field("name");
    const init = unwrap(binding?.field("value"));
    if (!name || !init || loc(name).file !== loc(node).file || name.range().start.index >= node.range().start.index) return null;
    const uses = (references.get(name) ?? []).filter(({ node: use }) => !use.equals(name));
    if (uses.length !== 1 || !uses[0]!.node.equals(node)) return null;
    return literalContainer(init, depth + 1);
  };

  // Stop at a dynamic options object and carry the unread part of the path to its caller.
  const project = (value: SgNode | null | undefined, path: readonly string[]) => {
    let node = unwrap(value);
    for (let i = 0; node && i < path.length; i++) {
      const object = literalContainer(node);
      if (object?.kind() === "object") {
        const fields = named(object).filter((part) => part.kind() !== "comment");
        if (fields.some((part) => !["pair", "shorthand_property_identifier"].includes(String(part.kind())) || part.field("key")?.kind() === "computed_property_name")) {
          return { node, path: path.slice(i) };
        }
        const matching = fields.filter((part) => (part.field("key")?.text().replace(/^["']|["']$/g, "") ?? part.text()) === path[i]);
        if (matching.length > 1) return { node, path: path.slice(i) };
        if (!matching.length) return null;
        node = unwrap(matching[0]!.kind() === "pair" ? matching[0]!.field("value") : matching[0]);
        continue;
      }
      return { node, path: path.slice(i) };
    }
    return node ? { node, path: [] as readonly string[] } : null;
  };

  const modelInput = (call: SgNode, from: Arg) => {
    const source = typeof from === "object" && "chain" in from ? facts.syntax.chainCalls(call, from.chain).call : call;
    if (!source) return null;
    const option = typeof from === "object" ? from.option : undefined;
    const index = typeof from === "number" ? from : from.arg;
    const passed = args(source);
    if (passed.slice(0, index + 1).some((arg) => arg.kind() === "spread_element")) return null;
    return project(passed[index], typeof option === "string" ? [option] : option ?? []);
  };

  const opOf = async (call: SgNode): Promise<{ op: CryptoOp; api: string } | null> => {
    const ref = await facts.apiOfCall(call, ctx);
    if (!ref) return null;
    const op = ref.library.crypto?.find((fact) => facts.apiMatches(fact.api, ref.api));
    if (!op || op.scope === "symmetric") return null;
    return { op, api: `${ref.library.library.name}.${ref.api}` };
  };

  const literal = (node: SgNode | null | undefined) => strVal(constValue(node, definition));
  // Compare a binding and a static projection, never just two spellings of a property.
  const place = (node: SgNode | null | undefined, depth = 0): string | null => {
    const n = unwrap(node);
    if (!n || depth > 8) return null;
    if (n.kind() === "member_expression" && !n.field("optional_chain")) {
      const base = place(n.field("object"), depth + 1);
      const property = n.field("property");
      return base && property?.kind() === "property_identifier" ? `${base}.${property.text()}` : null;
    }
    if (n.kind() !== "identifier" && n.kind() !== "shorthand_property_identifier") return null;
    const declaration = constDeclaration(n);
    const init = unwrap(declaration?.field("value"));
    if (init) return place(init, depth + 1) ?? declaration!.key();
    const binding = definition.get(n)?.[0]?.node;
    // No mutability proof for let/var bindings. Parameters (in particular) may be
    // compared, but don't use a branch proof if the binding is assigned in this function.
    const fn = enclosingFn(n);
    if (!fn) return null;
    const pattern = binding?.field("pattern") ?? binding?.field("left") ?? binding;
    const param = paramNodes(fn).find((candidate) => candidate?.equals(n) || (pattern && candidate?.equals(pattern)));
    return param?.key() ?? null;
  };

  const writesByFn = new Map<string, (string | null)[]>();
  const isWritten = (fn: SgNode, selected: string): boolean => {
    let writes = writesByFn.get(fn.key());
    if (!writes) {
      writes = fn.findAll({ rule: { any: [{ kind: "assignment_expression" }, { kind: "augmented_assignment_expression" }, { kind: "update_expression" }] } }).map((write) => {
        const lhs = unwrap(write.field("left") ?? write.field("argument"));
        return place(lhs?.kind() === "subscript_expression" ? lhs.field("object") : lhs);
      });
      writesByFn.set(fn.key(), writes);
    }
    return writes.some((lhs) => lhs && (selected === lhs || selected.startsWith(`${lhs}.`) || lhs.startsWith(`${selected}.`)));
  };

  const guardEvidence = (at: SgNode, node: SgNode, path: readonly string[], role: Role): Evidence => {
    const base = place(node);
    // Guards narrow only the selected algorithm or the standardized JWK key type.
    // Don't attach a guard on a decoded payload to a different key/algorithm.
    const selected = base && [base, ...path, ...(role.kind === "key" ? ["kty"] : [])].join(".");
    const fn = enclosingFn(at);
    if (!selected || !fn || !enclosingFn(node)?.equals(fn)) return unknown;
    // Refuse to narrow a potentially reassigned input. Property writes are
    // conservatively treated as writes to the entire projected value.
    if (isWritten(fn, selected)) return unknown;
    const test = (condition: SgNode | null, yes: boolean, depth = 0): Evidence => {
      const expr = unwrap(condition);
      if (!expr || depth > 8) return unknown;
      if (expr.kind() === "unary_expression" && expr.field("operator")?.text() === "!") return test(expr.field("argument"), !yes, depth + 1);
      if (expr.kind() === "binary_expression") {
        const op = expr.field("operator")?.text();
        if ((yes && op === "&&") || (!yes && op === "||")) return combine([test(expr.field("left"), yes, depth + 1), test(expr.field("right"), yes, depth + 1)]);
        if (!((yes && op === "===") || (!yes && op === "!=="))) return unknown;
        const left = expr.field("left");
        const right = expr.field("right");
        const value = place(left) === selected ? literal(right) : place(right) === selected ? literal(left) : null;
        return value === null ? unknown : role.kind === "key" ? jwkType(value) : algorithmEvidence(value, role.names);
      }
      if (!yes || role.kind !== "algorithm" || role.names !== "jwa" || expr.kind() !== "call_expression") return unknown;
      const callee = expr.field("function");
      if (callee?.kind() !== "member_expression") return unknown;
      const receiver = unwrap(callee.field("object"));
      const method = callee.field("property")?.text();
      const [argument] = args(expr);
      if (method === "startsWith" && place(receiver) === selected && literal(argument) === "HS" && args(expr).length === 1) return symmetric;
      if (method === "test" && receiver?.kind() === "regex" && place(argument) === selected &&
          ["/^HS/", "/^(A|dir$)/"].includes(receiver.text())) return symmetric;
      return unknown;
    };
    const abrupt = (statement: SgNode | null): boolean => {
      if (!statement) return false;
      if (statement.kind() === "return_statement" || statement.kind() === "throw_statement") return true;
      const statements = named(statement).filter((part) => part.kind() !== "comment");
      return statement.kind() === "statement_block" && statements.length === 1 && abrupt(statements[0]!);
    };
    const result: Evidence[] = [];
    for (let child = at, parent = child.parent(); parent && !parent.equals(fn); child = parent, parent = parent.parent()) {
      if (parent.kind() === "if_statement") {
        const yes = parent.field("consequence")?.equals(child);
        const no = child.kind() === "else_clause";
        if (yes || no) result.push(test(parent.field("condition"), Boolean(yes)));
      }
      if (parent.kind() !== "statement_block") continue;
      for (const statement of named(parent)) {
        if (statement.equals(child)) break;
        if (statement.kind() === "if_statement" && abrupt(statement.field("consequence")) && !statement.field("alternative")) {
          result.push(test(statement.field("condition"), false));
        }
      }
    }
    return combine(result);
  };

  function jwkType(kind: string | null): Evidence {
    if (kind === "oct") return symmetric;
    if (kind === "AKP") return asymmetricKey;
    return kind === "RSA" || kind === "EC" || kind === "OKP" ? publicKey : unknown;
  }

  const evaluate = async (at: SgNode, input: NonNullable<ReturnType<typeof project>>, role: Role, depth = 0): Promise<Evidence> => {
    const { node, path } = input;
    if (depth > 6) return unknown;
    const guard = guardEvidence(at, node, path, role);
    if (path.length) return guard;
    if (role.kind === "algorithm") {
      const value = literalContainer(node);
      if (role.list && value?.kind() === "array") {
        const elements = named(value).filter((item) => item.kind() !== "comment");
        const entries = await Promise.all(elements.map((item) => evaluate(at, { node: item, path: [] }, { kind: "algorithm", names: role.names }, depth + 1)));
        return entries.length && entries.every((entry) => entry.scope !== "unknown") ? combine(entries) : mixed;
      }
      const name = role.list ? null : literal(node);
      return name === null ? guard : combine([guard, algorithmEvidence(name, role.names)]);
    }
    const object = literalContainer(node);
    if (object?.kind() === "object") {
      // Spreads and computed/duplicate keys can replace the observed key kind.
      const fields = named(object).filter((part) => part.kind() !== "comment");
      const name = (part: SgNode) => part.field("key")?.text().replace(/^["']|["']$/g, "") ?? part.text();
      if (fields.some((part) => !["pair", "shorthand_property_identifier"].includes(String(part.kind())) || part.field("key")?.kind() === "computed_property_name") || fields.filter((part) => name(part) === "kty").length !== 1) return guard;
      return combine([guard, jwkType(literal(project(object, ["kty"])?.node))]);
    }
    if (node.kind() === "ternary_expression") {
      const branches = await Promise.all(["consequence", "alternative"].map(async (field) => {
        const branch = project(node.field(field), []);
        return branch ? evaluate(at, branch, role, depth + 1) : unknown;
      }));
      return branches.every((branch) => branch.scope === branches[0]!.scope) ? combine([guard, ...branches]) : mixed;
    }
    const next = initializer(node);
    if (next && ["identifier", "call_expression", "new_expression"].includes(String(next.kind()))) {
      return combine([guard, await evaluate(at, { node: next, path }, role, depth + 1)]);
    }
    if (node.kind() !== "call_expression" && node.kind() !== "new_expression") return guard;
    const ref = await facts.apiOfCall(node, ctx);
    if (!ref || ref.interprocedural) return guard;
    const maker = ref.library.crypto?.find((fact) => facts.apiMatches(fact.api, ref.api));
    if (maker?.operation !== "keygen" && maker?.operation !== "key-import") return guard;
    if (maker.scope === "symmetric") return combine([guard, symmetric]);
    if (maker.scope === "public-key") return combine([guard, asymmetricKey]);
    const evidence = await Promise.all((maker.algorithm ?? []).map(async (rule) => {
      if (!("from" in rule)) return unknown;
      const source = modelInput(node, rule.from);
      return source ? evaluate(node, source, { kind: "algorithm", names: rule.names, list: rule.list }, depth + 1) : unknown;
    }));
    const key = maker.key === undefined ? null : modelInput(node, maker.key);
    if (key) evidence.push(await evaluate(node, key, role, depth + 1));
    return combine([guard, ...evidence]);
  };

  const forwardInput = (input: NonNullable<ReturnType<typeof project>>, params: (SgNode | null)[], role: Role): Input | undefined => {
    const source = place(input.node);
    if (!source) return;
    const fn = enclosingFn(input.node);
    if (!fn || isWritten(fn, [source, ...input.path].join("."))) return;
    for (const [index, param] of params.entries()) {
      if (!param) continue;
      const binding = place(param);
      if (!binding || (source !== binding && !source.startsWith(`${binding}.`))) continue;
      const projection = source === binding ? [] : source.slice(binding.length + 1).split(".");
      return { param: index, path: [...projection, ...input.path], role };
    }
  };

  const summarize = async (call: SgNode, fn: SgNode, op: CryptoOp, inner: Inner): Promise<Forward> => {
    const sources: Forward["sources"] = [];
    const params = paramNodes(fn);
    const add = async (arg: Arg, role: Role) => {
      let input = modelInput(call, arg);
      if (!input) return;
      // [alg] is a modeled allow-list with exactly one forwarded algorithm.
      const container = literalContainer(input.node);
      const expressions = named(container);
      if (role.kind === "algorithm" && role.list && !input.path.length &&
          container?.kind() === "array" && expressions.length === 1 &&
          place(expressions[0])) {
        input = { node: expressions[0]!, path: [] };
        role = { kind: "algorithm", names: role.names };
      }
      sources.push({ role, input: forwardInput(input, params, role), evidence: await evaluate(call, input, role) });
    };
    for (const rule of op.algorithm ?? []) {
      if ("from" in rule) await add(rule.from, { kind: "algorithm", names: rule.names, list: rule.list });
    }
    if (op.key !== undefined) await add(op.key, { kind: "key" });
    return { sources, chain: [linkOf(fn)], inner };
  };

  const sites = new Map<string, WrapperSite>();
  const innerId = (inner: Inner) => `${inner.file}:${inner.line}:${inner.api}`;
  const evaluateCall = async (call: SgNode, forward: Forward, params: (SgNode | null)[] = []): Promise<Forward["sources"]> => {
    const passed = args(call);
    const spread = passed.findIndex((node) => node.kind() === "spread_element");
    return (await Promise.all(forward.sources.map(async ({ role, input, evidence }) => {
      if (!input) return { role, evidence };
      if (spread >= 0 && spread <= input.param) return { role, evidence };
      const projected = project(passed[input.param], input.path);
      return projected ? {
        role,
        input: forwardInput(projected, params, role),
        evidence: combine([evidence, await evaluate(call, projected, role)]),
      } : evidence.scope !== "unknown" ? { role, evidence } : null;
    }))).filter((source) => source !== null);
  };
  const scopeOf = (sources: Forward["sources"]): Evidence => {
    // Algorithm rules are ordered overrides (e.g. protected header, then options).
    // An unresolved higher-priority input must not make a symmetric fallback proof.
    const algorithms = sources.filter(({ role }) => role.kind === "algorithm");
    const index = algorithms.findIndex(({ evidence }) => evidence.scope !== "unknown" || evidence.mixed);
    const candidate = index < 0 ? unknown : algorithms[index]!.evidence;
    const algorithm = candidate.scope === "symmetric-safe" && index > 0 ? unknown : candidate;
    const keys = sources.filter(({ role }) => role.kind === "key").map(({ evidence }) => evidence);
    const both = combine([algorithm, ...keys]);
    return both.scope === "quantum-vulnerable" && algorithm.resolved ? algorithm : both;
  };
  const record = (call: SgNode, forward: Forward, evidence: Evidence) => {
    const at = loc(call);
    const key = `${at.file}:${at.line}:${innerId(forward.inner)}`;
    const prev = sites.get(key);
    // Multiple invocations on the same displayed line must all be symmetric
    // before that line can be dropped.
    const result = prev ? prev.scope !== evidence.scope ? unknown : combine([prev, evidence]) : evidence;
    sites.set(key, { file: at.file, line: at.line, chain: forward.chain, inner: forward.inner, scope: result.scope, resolved: result.resolved });
  };
  const invocationOf = (call: SgNode) => unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  const callersByFn = new Map<string, SgNode[]>();
  const hasCallbackCaller = new Set<string>();
  const callerSites = (fn: SgNode): SgNode[] => {
    const key = fn.key();
    let sites = callersByFn.get(key);
    if (!sites) {
      try {
        // A callback edge is useful for reach, but its site registers the callback;
        // it does not invoke the wrapper. An IIFE is real execution but not a named
        // abstraction to which we should move a finding.
        const edges = graph.callers.get(fn) ?? [];
        if (edges.some(({ via }) => via === "callback")) hasCallbackCaller.add(key);
        sites = edges
          .filter(({ via }) => via === "direct" || via === "method" || via === "constructor")
          .map(({ site }) => site)
          .filter((site) => {
            const invocation = site && invocationOf(site);
            return invocation && !FN_KINDS.has(String(invocation.kind())) && !enclosingFn(site)?.equals(fn);
          });
      } catch {
        sites = [];
      }
      callersByFn.set(key, sites);
    }
    return sites;
  };
  // Preserve lifting of simple body delegates, including those with a local key.
  // Multistep bodies need stronger evidence: an exact modeled input forwarded.
  const delegates = (fn: SgNode, call: SgNode): boolean => {
    let body = fn.field("body");
    if (body?.kind() === "statement_block") {
      const statements = named(body).filter((node) => node.kind() !== "comment");
      if (statements.length !== 1) return false;
      const statement = statements[0]!;
      if (statement.kind() !== "return_statement" && statement.kind() !== "expression_statement") return false;
      body = named(statement)[0] ?? null;
    }
    let value = unwrap(body);
    if (value?.kind() === "await_expression") value = unwrap(named(value)[0]);
    return Boolean(value?.equals(call));
  };
  const recordCall = async (call: SgNode, callee: SgNode, forward: Forward) => {
    const parent = enclosingFn(call);
    const sources = await evaluateCall(call, forward, parent ? paramNodes(parent) : []);
    const evidence = scopeOf(sources);
    if (evidence.scope === "symmetric-safe") {
      record(call, forward, evidence);
      return;
    }
    if (!parent || fnName(parent) === "<anonymous>" || forward.chain.length >= MAX_DEPTH) {
      record(call, forward, evidence);
      return;
    }
    const simple = delegates(parent, call);
    // Forwarding an entire context object that happens to contain a key is reach
    // evidence, not a second crypto wrapper. An algorithm option is explicitly modeled.
    const outer = simple || sources.some(({ input }) => input && (input.role.kind === "algorithm" || !input.path.length))
      ? callerSites(parent).filter((site) => !enclosingFn(site)?.equals(callee))
      : [];
    if (!simple || !outer.length || hasCallbackCaller.has(parent.key())) record(call, forward, evidence);
    const next: Forward = { ...forward, sources, chain: [linkOf(parent), ...forward.chain] };
    for (const site of outer) record(site, next, scopeOf(await evaluateCall(site, next)));
  };
  try {
    const calls = root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } });
    // Start at observed sinks. Unlike resolving calls one by one, this can find a caller
    // in another file even when there is no return-flow or definition edge for that call.
    const useKeys = new Set(uses.map(innerId));
    const useLines = new Set(uses.map(({ line }) => line));
    for (const call of calls) {
      if (!useLines.has(call.range().start.line + 1)) continue;
      const fn = enclosingFn(call);
      if (!fn) continue;
      const callers = callerSites(fn);
      if (!callers.length) continue;
      const modeled = await opOf(call);
      if (!modeled) continue;
      const inner = { ...loc(call), api: modeled.api };
      if (!useKeys.has(innerId(inner))) continue;
      const forward = await summarize(call, fn, modeled.op, inner);
      for (const site of callers) await recordCall(site, fn, forward);
    }
  } catch {
    // Keep the sites found before an unsupported lookup.
  }
  return [...sites.values()];
}
