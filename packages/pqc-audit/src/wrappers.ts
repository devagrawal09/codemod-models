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
import { type EntryAt, type Reach, JWA, KEY_TYPES, WEBCRYPTO, cryptoInventory } from "@codemod-models/crypto-inventory-1";
import { type ApiContext, type Arg, type AssetTable, type CryptoOp, type Vocabulary, securityFacts } from "@codemod-models/security-facts-1";
import { type WrapperLink, type WrapperScope, type WrapperSite } from "./report.ts";
import { failClosed, propagatesAwait } from "./verify-control.ts";
import { isTestPath } from "./test-context.ts";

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
  /** A return-flow proof, separate from a signature algorithm or quantum status. */
  keyKind?: WrapperSite["keyKind"];
}
interface Forward {
  sources: {
    role: Role; input?: Input; evidence: Evidence;
    // A resolver inside the wrapper may return a value derived from one of
    // its arguments, rather than the wrapper forwarding the key verbatim.
    deferred?: { at: SgNode; value: { node: SgNode; path: readonly string[] }; fn: SgNode; bind?: (frame: Frame) => Frame };
  }[];
  chain: WrapperLink[];
  inner: Inner;
  fn: SgNode;
  algorithmForwarded: boolean;
}
interface Frame { fn: SgNode; call: SgNode; parent?: Frame }

const unknown: Evidence = { scope: "unknown", resolved: null };
const symmetric: Evidence = { scope: "symmetric-safe", resolved: null };
const publicKey: Evidence = { scope: "quantum-vulnerable", resolved: null };
const asymmetricKey: Evidence = { ...unknown, asymmetric: true };
const mixed: Evidence = { ...unknown, mixed: true };
const isAsymmetric = (item: Evidence) => !item.mixed && (item.asymmetric || item.scope === "quantum-vulnerable");

// Unlike combine (independent evidence about one value), alternatives must
// agree. Missing paths cannot vote for the value on a path we did resolve.
function agree(origins: readonly Evidence[]): Evidence {
  if (origins.length && origins.every((item) => item.scope === "symmetric-safe")) return symmetric;
  if (origins.some((item) => item.mixed || item.scope === "symmetric-safe")) return mixed;
  if (!origins.length || !origins.every(isAsymmetric)) return unknown;
  if (origins.every((item) => item.scope === "quantum-vulnerable")) {
    const asset = origins[0]!.resolved;
    return asset && origins.every((item) => JSON.stringify(item.resolved) === JSON.stringify(asset))
      ? { ...publicKey, resolved: asset } : publicKey;
  }
  return asymmetricKey;
}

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
export async function wrapperSites(root: SgNode, ctx: ApiContext, uses: readonly Inner[], entries: readonly EntryAt[]): Promise<WrapperSite[]> {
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
    const binding = declared?.kind() === "variable_declarator" ? declared : declared?.parent();
    const name = binding?.kind() === "variable_declarator" ? binding.field("name") : null;
    return binding && declared && name?.kind() === "identifier" && (declared.equals(binding) || declared.equals(name)) &&
      /^const\b/.test(binding.parent()?.text() ?? "") ? binding : null;
  };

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

  const flow = ctx.lookups.flow;
  const stepsNamed = (node: SgNode | null) => named(node).filter((part) => part.kind() !== "comment");
  const valueReturned = (node: SgNode) => stepsNamed(node)[0] ?? null;
  // Return edges omit implicit undefined and bare returns. Count those as
  // unresolved alternatives. Don't try to prove completion through loops,
  // switch or finally; conservatively keep those unproven.
  const exits = (statement: SgNode | null, depth = 0): boolean => {
    if (!statement || depth > 16) return false;
    switch (statement.kind()) {
      case "return_statement": return !!valueReturned(statement);
      case "throw_statement": return true;
      case "statement_block": return stepsNamed(statement).some((part) => exits(part, depth + 1));
      case "if_statement": {
        const otherwise = statement.field("alternative");
        return exits(statement.field("consequence"), depth + 1) &&
          exits(otherwise?.kind() === "else_clause" ? stepsNamed(otherwise)[0] ?? null : otherwise, depth + 1);
      }
      default: return false;
    }
  };
  const returnValues = (fn: SgNode): SgNode[] | null => {
    const body = fn.field("body");
    if (!body || String(fn.kind()).startsWith("generator_") || fn.children().some((part) => part.kind() === "*")) return null;
    if (body.kind() !== "statement_block") return [body];
    if (!exits(body)) return null;
    const values = body.findAll({ rule: { kind: "return_statement" } })
      .filter((node) => enclosingFn(node)?.equals(fn)).map(valueReturned);
    return values.every((value): value is SgNode => value !== null) ? values : null;
  };
  const destructuredConst = (node: SgNode) => {
    const reads = (flow.sources.get(node) ?? []).filter(({ via }) => via === "read");
    const binding = reads.length === 1 ? reads[0]!.node : null;
    const property = binding?.parent()?.kind() === "pair_pattern" ? binding.parent() : binding;
    const pattern = property?.parent();
    const decl = pattern?.parent();
    const key = property?.kind() === "shorthand_property_identifier_pattern" ? property.text() :
      property?.field("value")?.kind() === "identifier" && property.field("key")?.kind() === "property_identifier"
        ? property.field("key")?.text() : null;
    if (key && pattern?.kind() === "object_pattern" && decl?.kind() === "variable_declarator" &&
        loc(decl).file === loc(node).file && decl.range().start.index < node.range().start.index &&
        /^const\b/.test(decl.parent()?.text() ?? "")) return { key, value: decl.field("value") };
  };

  // This does not resolve a callee. Start with the engine's exact target and
  // recover the origin of a partial application when its binding is visible.
  // Arbitrary callback pipelines, mutable containers and alternate returns
  // are not proofs of the selected field.
  const boundAt = (value: SgNode | null, path: readonly string[] = [], depth = 0): SgNode | null => {
    const node = unwrap(value);
    if (!node || depth > 8 || node.field("optional_chain")) return null;
    if (node.kind() === "member_expression" && node.field("property")?.kind() === "property_identifier") {
      return boundAt(node.field("object"), [node.field("property")!.text(), ...path], depth + 1);
    }
    if (node.kind() === "identifier" || node.kind() === "shorthand_property_identifier") {
      const decl = constDeclaration(node);
      const name = decl?.field("name");
      if (decl && name && loc(decl).file === loc(node).file && decl.range().start.index < node.range().start.index) {
        const uses = (references.get(name) ?? []).filter(({ node: use }) => !use.equals(name));
        if (path.length && (decl.parent()?.parent()?.kind() === "export_statement" ||
            uses.length !== 1 || !uses[0]!.node.equals(node))) return null;
        return boundAt(decl.field("value"), path, depth + 1);
      }
      const selected = destructuredConst(node);
      return selected ? boundAt(selected.value, [selected.key, ...path], depth + 1) : null;
    }
    if (node.kind() === "object" && path.length) {
      // Escaped property names can alias another key after JS decodes them.
      if (path[0] === "__proto__" || stepsNamed(node).some((part) => part.field("key")?.text().includes("\\"))) return null;
      const selected = project(node, [path[0]!]);
      if (!selected || selected.path.length) return null;
      // Don't follow a shared nested object through a field of a fresh outer one.
      if (path.length > 1 && !["object", "call_expression"].includes(String(selected.node.kind()))) return null;
      return boundAt(selected.node, path.slice(1), depth + 1);
    }
    if (node.kind() !== "call_expression") return null;
    const callee = unwrap(node.field("function"));
    if (!callee || callee.field("optional_chain")) return null;
    if (!path.length && callee.kind() === "member_expression" && callee.field("property")?.text() === "bind") return node;
    const edges = graph.callees.get(node) ?? [];
    const edge = edges[0];
    if (edges.length !== 1 || !edge || !["direct", "method"].includes(edge.via) ||
        edge.node.children().some((part) => part.kind() === "async")) return null;
    const returned = returnValues(edge.node);
    const origins = (flow.returns.get(node) ?? []).filter(({ crossing }) => crossing === "into");
    const result = returned?.length === 1 ? unwrap(returned[0]) : null;
    if (!result || origins.length !== 1 || !unwrap(origins[0]!.node)?.equals(result)) return null;
    // A shared object returned through an alias may have escaped on an earlier call.
    if (path.length && result.kind() !== "object") return null;
    return boundAt(result, path, depth + 1);
  };

  const passedTo = (call: SgNode, fn: SgNode): (SgNode | undefined)[] => {
    const written = args(call);
    const params = paramNodes(fn);
    const indexOf = (arg: SgNode) => {
      const targets = (flow.calls.get(arg) ?? []).flatMap(({ node, crossing }) => {
        if (crossing !== "into") return [];
        const index = params.findIndex((param) => param?.equals(node));
        return index < 0 ? [] : [index];
      });
      return new Set(targets).size === 1 ? targets[0] : undefined;
    };
    const invocation = unwrap(call.field("function"));
    const binding = invocation && !invocation.field("optional_chain") && !call.field("optional_chain") ? boundAt(invocation) : null;
    const bound = binding ? args(binding).slice(1) : [];
    const spread = written.findIndex((arg) => arg.kind() === "spread_element");
    const positional = spread < 0 ? written : written.slice(0, spread);
    const mapped = positional.map(indexOf);
    // A user-defined .bind is not Function.prototype.bind. Require semantic
    // parameter edges from its prefix arguments to the very function invoked.
    if (bound.length && mapped.every((index, i) => index === undefined || index === bound.length + i) &&
        bound.every((arg, index) => arg.kind() !== "spread_element" && indexOf(arg) === index)) {
      const targets = graph.callees.get(call) ?? [];
      if (targets.length === 1 && targets[0]!.node.equals(fn)) return [...bound, ...written];
    }
    if (!mapped.some((index, writtenIndex) => index !== undefined && index !== writtenIndex)) return written;
    // The graph can know about partial application without exposing the
    // origin of the bound slots (e.g. a collection callback). Never shift an
    // ordinary written argument into one of those slots.
    const proven: (SgNode | undefined)[] = [];
    for (const [writtenIndex, index] of mapped.entries()) {
      if (index !== undefined && mapped.indexOf(index) === mapped.lastIndexOf(index)) proven[index] = positional[writtenIndex];
    }
    return proven;
  };
  // A spread after a named property can override it, but a statically absent
  // own property in that spread cannot. Resolve only literal objects and
  // actual arguments of exact wrapper calls; never guess through a dynamic
  // spread, an accessor or an escaped container.
  type Property = { kind: "unknown" | "absent" } | { kind: "value"; node: SgNode; frame?: Frame };
  const propertyAt = (value: SgNode, path: readonly string[], frame?: Frame, depth = 0): Property => {
    if (depth > 12) return { kind: "unknown" };
    // Resolve each property independently: once a spread supplies the outer
    // property, a missing nested property cannot fall back to an earlier one.
    if (path.length > 1) {
      const outer = propertyAt(value, path.slice(0, 1), frame, depth + 1);
      return outer.kind === "value" ? propertyAt(outer.node, path.slice(1), outer.frame, depth + 1) : outer;
    }
    const node = unwrap(value);
    if (!node) return { kind: "unknown" };
    if (node.kind() === "member_expression" && !node.field("optional_chain")) {
      const member = node.field("property");
      const receiver = node.field("object");
      if (receiver && member?.kind() === "property_identifier") return propertyAt(receiver, [member.text(), ...path], frame, depth + 1);
    }
    const binding = frame && paramNodes(frame.fn).findIndex((param) => param && place(node) === place(param));
    if (frame && binding !== undefined && binding >= 0) {
      if (!exactCall(frame.call, frame.fn)) return { kind: "unknown" };
      const param = paramNodes(frame.fn)[binding]!;
      if (isWritten(frame.fn, [param.key(), ...path].join("."))) return { kind: "unknown" };
      if (path.length && (references.get(param) ?? []).some(({ node: use }) => {
        if (use.equals(node) || use.equals(param)) return false;
        const access = use.parent();
        const property = access?.field("property");
        // Reject aliases/escapes and any other access to this same property,
        // including method calls that could mutate the selected object.
        return access?.kind() !== "member_expression" || !access.field("object")?.equals(use) ||
          property?.kind() !== "property_identifier" || property.text() === path[0];
      })) return { kind: "unknown" };
      const passed = passedTo(frame.call, frame.fn);
      const actual = passed[binding];
      if (!passed.slice(0, binding + 1).some((arg) => arg?.kind() === "spread_element")) {
        if (actual) return propertyAt(actual, path, frame.parent, depth + 1);
        if (args(frame.call).length <= binding && passed.length === args(frame.call).length) {
          const formal = param.parent();
          const fallback = formal?.kind() === "assignment_pattern" ? formal.field("right") : formal?.field("value");
          if (fallback) return propertyAt(fallback, path, frame, depth + 1);
        }
      }
      return { kind: "unknown" };
    }
    if (!path.length) return { kind: "value", node, frame };
    const object = literalContainer(node);
    if (object?.kind() !== "object" || path[0] === "__proto__") return { kind: "unknown" };
    const parts = stepsNamed(object);
    if (parts.some((part) => {
      const key = part.field("key");
      return !["pair", "shorthand_property_identifier", "spread_element"].includes(String(part.kind())) ||
        key?.kind() === "computed_property_name" || key?.text().includes("\\") ||
        key?.text().replace(/^["']|["']$/g, "") === "__proto__";
    })) return { kind: "unknown" };
    for (const part of parts.reverse()) {
      if (part.kind() === "spread_element") {
        const source = stepsNamed(part)[0];
        const result = source ? propertyAt(source, path, frame, depth + 1) : { kind: "unknown" as const };
        if (result.kind !== "absent") return result;
        continue;
      }
      const key = part.field("key") ?? part.field("name");
      const name = key?.text().replace(/^["']|["']$/g, "") ?? part.text();
      if (name !== path[0]) continue;
      const selected = part.kind() === "shorthand_property_identifier" ? part : part.field("value");
      return selected ? propertyAt(selected, [], frame, depth + 1) : { kind: "unknown" };
    }
    return { kind: "absent" };
  };
  const provenance = (result: Evidence): Evidence => result.scope === "symmetric-safe" ? result :
    { ...result, keyKind: isAsymmetric(result) ? "asymmetric" : "unknown" };

  const evaluate = async (
    at: SgNode, input: NonNullable<ReturnType<typeof project>>, role: Role,
    depth = 0, frame?: Frame, budget = { remaining: 64 },
  ): Promise<Evidence> => {
    const { node, path } = input;
    if (depth > 12 || --budget.remaining < 0) return mixed;
    const guard = guardEvidence(at, node, path, role);
    if (role.kind === "algorithm") {
      if (path.length) {
        const selected = propertyAt(node, path, frame);
        return selected.kind === "value"
          ? combine([guard, await evaluate(at, { node: selected.node, path: [] }, role, depth + 1, selected.frame, budget)])
          : guard;
      }
      const value = literalContainer(node);
      if (role.list && value?.kind() === "array") {
        const elements = named(value).filter((item) => item.kind() !== "comment");
        const entries = await Promise.all(elements.map((item) => evaluate(at, { node: item, path: [] }, { kind: "algorithm", names: role.names }, depth + 1, frame, budget)));
        return entries.length && entries.every((entry) => entry.scope !== "unknown") ? combine(entries) : mixed;
      }
      const name = role.list ? null : literal(node);
      return name === null ? guard : combine([guard, algorithmEvidence(name, role.names)]);
    }
    const follow = (next: SgNode | null | undefined, selection = path, inFrame = frame): Promise<Evidence> => {
      const projected = project(next, selection);
      return projected ? evaluate(node, projected, role, depth + 1, inFrame, budget) : Promise.resolve(unknown);
    };
    const object = literalContainer(node);
    if (!path.length && object?.kind() === "object") {
      // Spreads and computed/duplicate keys can replace the observed key kind.
      const fields = named(object).filter((part) => part.kind() !== "comment");
      const name = (part: SgNode) => part.field("key")?.text().replace(/^["']|["']$/g, "") ?? part.text();
      if (fields.some((part) => !["pair", "shorthand_property_identifier"].includes(String(part.kind())) || part.field("key")?.kind() === "computed_property_name") || fields.filter((part) => name(part) === "kty").length !== 1) return guard;
      return combine([guard, jwkType(literal(project(object, ["kty"])?.node))]);
    }
    if (node.kind() === "ternary_expression") {
      const branches = await Promise.all(["consequence", "alternative"].map((field) => follow(node.field(field))));
      return combine([guard, agree(branches)]);
    }
    if (node.kind() === "identifier" || node.kind() === "shorthand_property_identifier") {
      // Do not trace mutable bindings: sources can report an assignment that
      // only happens after the use, or omit an uninitialized path.
      const decl = constDeclaration(node);
      if (decl) {
        const init = unwrap(decl.field("value"));
        if (init && init.kind() !== "object" && loc(decl).file === loc(node).file &&
            decl.range().start.index < node.range().start.index) return follow(init);
        return guard;
      }
      const reads = (flow.sources.get(node) ?? []).filter((edge) => edge.via === "read");
      if (frame && reads.length === 1 && reads[0]!.kind === "parameter") {
        const input = forwardInput({ node, path }, paramNodes(frame.fn), role);
        const passed = passedTo(frame.call, frame.fn);
        if (input && !passed.slice(0, input.param + 1).some((arg) => arg?.kind() === "spread_element")) {
          const origin = project(passed[input.param], input.path);
          if (origin) return evaluate(frame.call, origin, role, depth + 1, frame.parent, budget);
        }
        return guard;
      }
      // Simple const destructuring is a projection, not the pair object.
      const selected = destructuredConst(node);
      if (selected) return follow(selected.value, [selected.key, ...path]);
      return guard;
    }
    if (node.kind() === "member_expression" && !node.field("optional_chain")) {
      const property = node.field("property");
      const receiver = unwrap(node.field("object"));
      if (property?.kind() === "property_identifier" && receiver) {
        // The pinned provider doesn't expose getter edges. A fresh object
        // literal (or a non-escaping const) still gives an exact own getter.
        const object = literalContainer(receiver);
        const members = object?.kind() === "object" ? stepsNamed(object) : [];
        if (members.length && members.every((part) => ["pair", "method_definition", "shorthand_property_identifier"].includes(String(part.kind())) &&
            (part.field("key") ?? part.field("name"))?.kind() !== "computed_property_name")) {
          const candidates = members.filter((part) => ((part.field("key") ?? part.field("name"))?.text() ?? part.text()).replace(/^["']|["']$/g, "") === property.text());
          const getter = candidates.length === 1 && candidates[0]!.children().some((part) => part.kind() === "get") ? candidates[0]! : null;
          if (getter) {
            const values = returnValues(getter) ?? [];
            return provenance(agree(await Promise.all(values.map((value) => follow(value)))));
          }
        }
        return follow(receiver, [property.text(), ...path]);
      }
    }
    if (node.kind() !== "call_expression" && node.kind() !== "new_expression") return guard;
    const ref = await facts.apiOfCall(node, ctx);
    const maker = ref && !ref.interprocedural ? ref.library.crypto?.find((fact) => facts.apiMatches(fact.api, ref.api)) : undefined;
    if (!maker) {
      const callee = unwrap(node.field("function"));
      if (node.kind() !== "call_expression" || node.field("optional_chain") || callee?.field("optional_chain") ||
          ["apply", "bind", "call"].includes(callee?.field("property")?.text() ?? "")) return guard;
      const edges = (graph.callees.get(node) ?? []).filter(({ via }) => via === "direct" || via === "method");
      // Callback registration, unresolved dispatch and partial target sets
      // are not evidence that this invocation returns a key.
      if (edges.length !== 1) return guard;
      const fn = edges[0]!.node;
      const expected = returnValues(fn);
      if (!expected?.length) return provenance(unknown);
      const returns = (flow.returns.get(node) ?? []).filter(({ crossing }) => crossing === "into");
      const returnedKeys = new Set(returns.map(({ node: origin }) => unwrap(origin)?.key()));
      if (expected.some((value) => !returnedKeys.has(unwrap(value)?.key()))) return provenance(unknown);
      const origins = await Promise.all(returns.map(({ node: origin }) => follow(origin, path, { fn, call: node, parent: frame })));
      return provenance(agree(origins));
    }
    if (maker.operation !== "keygen" && maker.operation !== "key-import") return guard;
    const result = maker.keyResult;
    if (result && "asymmetric" in result) {
      if (result.members ? path.length !== 1 || !result.members.includes(path[0]!) : path.length > 0) return guard;
    } else if (path.length) return guard;
    if (result && "from" in result) {
      const source = modelInput(node, result.from);
      return source ? evaluate(node, source, role, depth + 1, frame, budget) : guard;
    }
    if (maker.scope === "symmetric") return combine([guard, symmetric]);
    if (maker.scope === "public-key") return combine([guard, asymmetricKey]);
    // The import hint does not prove the kind of an opaque key (nor override
    // an explicit kty). This applies to any key-import model with a key input.
    const key = maker.key === undefined ? null : modelInput(node, maker.key);
    if (maker.operation === "key-import" && maker.key !== undefined) {
      const kind = key ? await evaluate(node, key, role, depth + 1, frame, budget) : unknown;
      if (kind.scope === "unknown" && !kind.asymmetric) return kind;
      const evidence = await Promise.all((maker.algorithm ?? []).flatMap((rule) => {
        if (!("from" in rule)) return [];
        const source = modelInput(node, rule.from);
        return source ? [evaluate(node, source, { kind: "algorithm", names: rule.names, list: rule.list }, depth + 1, frame, budget)] : [];
      }));
      return evidence.some((other) => (isAsymmetric(kind) && other.scope === "symmetric-safe") ||
        (kind.scope === "symmetric-safe" && isAsymmetric(other))) ? mixed : combine([kind, ...evidence]);
    }
    const evidence = await Promise.all((maker.algorithm ?? []).map(async (rule) => {
      if (!("from" in rule)) return unknown;
      const source = modelInput(node, rule.from);
      return source ? evaluate(node, source, { kind: "algorithm", names: rule.names, list: rule.list }, depth + 1, frame, budget) : unknown;
    }));
    if (result && "asymmetric" in result) return evidence.some(isAsymmetric) ? combine(evidence) : asymmetricKey;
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
      const forwarded = forwardInput(input, params, role);
      const evidence = await evaluate(call, input, role);
      const deferred = !forwarded && (role.kind === "key" && evidence.keyKind === "unknown" ||
        role.kind === "algorithm" && evidence.scope === "unknown" && input.path.length > 0 && literalContainer(input.node)?.kind() === "object")
        ? { at: call, value: input, fn } : undefined;
      sources.push({ role, input: forwarded, evidence, deferred });
    };
    for (const rule of op.algorithm ?? []) {
      if ("from" in rule) await add(rule.from, { kind: "algorithm", names: rule.names, list: rule.list });
    }
    if (op.key !== undefined) await add(op.key, { kind: "key" });
    return { sources, chain: [linkOf(fn)], inner, fn, algorithmForwarded: sources.some(({ input, role, deferred }) => role.kind === "algorithm" && (input || deferred)) };
  };

  const sites = new Map<string, { site: WrapperSite; call: SgNode }>();
  const innerId = (inner: Inner) => `${inner.file}:${inner.line}:${inner.api}`;
  const evaluateCall = async (call: SgNode, forward: Forward, parent?: SgNode | null): Promise<Forward["sources"]> => {
    const params = parent ? paramNodes(parent) : [];
    const passed = forward.sources.some(({ input }) => input) ? passedTo(call, forward.fn) : [];
    const spread = passed.findIndex((node) => node?.kind() === "spread_element");
    return (await Promise.all(forward.sources.map(async ({ role, input, evidence, deferred }) => {
      if (deferred) {
        const bind = (outer?: Frame) => {
          const current = { fn: deferred.fn, call, parent: outer };
          return deferred.bind ? deferred.bind(current) : current;
        };
        const actual = await evaluate(deferred.at, deferred.value, role, 0, bind());
        const unresolved = role.kind === "key" ? actual.keyKind === "unknown" : actual.scope === "unknown";
        return { role, evidence: actual, deferred: parent && unresolved ? { ...deferred, fn: parent, bind } : undefined };
      }
      if (!input) return { role, evidence };
      if (spread >= 0 && spread <= input.param) return { role, evidence };
      const projected = project(passed[input.param], input.path);
      if (!projected) return evidence.scope !== "unknown" ? { role, evidence } : null;
      const actual = await evaluate(call, projected, role);
      return {
        role,
        input: forwardInput(projected, params, role),
        evidence: { ...combine([evidence, actual]), keyKind: actual.keyKind ?? evidence.keyKind },
      };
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
    const result = both.scope === "quantum-vulnerable" && algorithm.resolved ? algorithm : both;
    const keyKind = keys.some((item) => item.keyKind === "unknown") ? "unknown" : keys.find((item) => item.keyKind)?.keyKind;
    // The explicit signature algorithm remains evidence, but its symmetric
    // hint cannot exclude a finding when the resolver's key kind is unknown.
    if (keyKind === "unknown" && result.scope === "symmetric-safe") return { ...unknown, keyKind };
    return { ...result, keyKind };
  };
  const record = (call: SgNode, forward: Forward, evidence: Evidence, validation?: true) => {
    const at = loc(call);
    const key = `${at.file}:${at.line}:${innerId(forward.inner)}`;
    const prev = sites.get(key)?.site;
    // Multiple invocations on the same displayed line must all be symmetric
    // before that line can be dropped.
    const result = prev ? prev.scope !== evidence.scope ? unknown : combine([prev, evidence]) : evidence;
    const keyKind = !prev || prev.keyKind === evidence.keyKind ? evidence.keyKind : "unknown";
    sites.set(key, { call, site: { file: at.file, line: at.line, chain: forward.chain, inner: forward.inner, scope: result.scope, resolved: result.resolved,
      ...(keyKind ? { keyKind } : {}), ...(forward.algorithmForwarded ? { algorithmForwarded: true } : {}),
      ...((validation || prev?.validation) ? { validation: true } : {}) } });
  };
  const invocationOf = (call: SgNode) => unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
  const exactCall = (call: SgNode, fn: SgNode): boolean => {
    if (call.kind() !== "call_expression" || call.field("optional_chain") || call.field("function")?.field("optional_chain")) return false;
    // An inline callback argument can add a callback edge at the same AST
    // node. It is not an alternate target of the invocation itself.
    const edges = (graph.callees.get(call) ?? []).filter(({ via }) => via !== "callback");
    return edges.length > 0 && edges.every(({ via, node }) => (via === "direct" || via === "method") && node.equals(fn));
  };
  const importsByFile = new Map<string, { named: Set<string>; namespaces: Set<string> }>();
  const directlyImported = (call: SgNode, fn: SgNode): boolean => {
    const { file } = loc(call);
    if (file === loc(fn).file || !exactCall(call, fn)) return false;
    let imports = importsByFile.get(file);
    if (!imports) {
      imports = { named: new Set(), namespaces: new Set() };
      for (const stmt of call.getRoot().root().findAll({ rule: { kind: "import_statement" } })) {
        if (/^import\s+type\b/.test(stmt.text())) continue;
        const clause = stepsNamed(stmt).find((part) => part.kind() === "import_clause");
        for (const part of stepsNamed(clause ?? null)) {
          if (part.kind() === "identifier") imports.named.add(part.text());
          if (part.kind() === "namespace_import") {
            const name = stepsNamed(part).find((child) => child.kind() === "identifier");
            if (name) imports.namespaces.add(name.text());
          }
          if (part.kind() === "named_imports") {
            for (const specifier of stepsNamed(part)) {
              const binding = specifier.field("alias") ?? specifier.field("name");
              if (binding?.kind() === "identifier") imports.named.add(binding.text());
            }
          }
        }
      }
      importsByFile.set(file, imports);
    }
    const callee = invocationOf(call);
    if (callee?.kind() === "identifier") return imports.named.has(callee.text());
    const base = callee?.field("object");
    return callee?.kind() === "member_expression" && base?.kind() === "identifier" && imports.namespaces.has(base.text());
  };
  const provenGate = (fn: SgNode, call: SgNode, kind: "rejects" | "false") =>
    failClosed(fn, call, kind, (retry) => exactCall(retry, fn));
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
  // An immediately invoked expression is not itself a wrapper site. When it
  // returns the crypto result and the owning function returns that same value,
  // discover callers of the owner instead. A callback registration, a dropped
  // value or a computed callee with no exact edge is not this shape.
  const inlineResultOwner = (fn: SgNode, result: SgNode): SgNode | null => {
    if (!["arrow_function", "function_expression", "function"].includes(String(fn.kind())) ||
        fn.field("name") || paramNodes(fn).length) return null;
    const ancestors = fn.ancestors();
    const invocation = ancestors.find((ancestor) => {
      if (ancestor.kind() !== "call_expression" || ancestor.field("optional_chain") || args(ancestor).length) return false;
      const callee = ancestor.field("function");
      if (!callee || (!fn.equals(callee) && !ancestors.some((part) => part.equals(callee)))) return false;
      const edges = graph.callees.get(ancestor) ?? [];
      return edges.length === 1 && edges[0]!.via === "direct" && edges[0]!.node.equals(fn);
    });
    if (!invocation) return null;
    const owner = enclosingFn(invocation);
    if (!owner || fnName(owner) === "<anonymous>") return null;
    const returned = returnValues(fn);
    if (returned?.length !== 1 || !unwrap(returned[0])?.equals(result)) return null;
    const returnedByOwner = (node: SgNode): boolean => {
      if (!enclosingFn(node)?.equals(owner)) return false;
      for (const parent of node.ancestors()) {
        if (parent.equals(owner)) return false;
        if (parent.kind() === "return_statement") return Boolean(unwrap(valueReturned(parent))?.equals(node));
      }
      return false;
    };
    if (returnedByOwner(invocation) || unwrap(owner.field("body"))?.equals(invocation)) return owner;
    const binding = invocation.ancestors().find((part) => part.kind() === "variable_declarator");
    const name = binding?.field("name");
    if (!binding || !name || name.kind() !== "identifier" || !/^const\b/.test(binding.parent()?.text() ?? "") ||
        !unwrap(binding.field("value"))?.equals(invocation) || !enclosingFn(binding)?.equals(owner)) return null;
    return (flow.uses.get(name) ?? []).some(({ node }) => returnedByOwner(node)) ? owner : null;
  };
  const recordCall = async (call: SgNode, callee: SgNode, forward: Forward, verifies: boolean) => {
    const enclosing = enclosingFn(call);
    const inlineOwner = enclosing && inlineResultOwner(enclosing, call);
    const parent = inlineOwner ?? enclosing;
    // The intermediate function has no formals. Don't bind its lexical reads
    // as if they were arguments at the outer invocation.
    const sources = await evaluateCall(call, forward, inlineOwner ? null : parent);
    const evidence = scopeOf(sources);
    const validation = verifies && directlyImported(call, callee) && propagatesAwait(call) ? true : undefined;
    if (evidence.scope === "symmetric-safe") {
      record(call, forward, evidence);
      return;
    }
    if (!parent || fnName(parent) === "<anonymous>" || forward.chain.length >= MAX_DEPTH) {
      record(call, forward, evidence, validation);
      return;
    }
    const simple = delegates(parent, call);
    // Forwarding an entire context object that happens to contain a key is reach
    // evidence, not a second crypto wrapper. An algorithm option is explicitly modeled.
    const forwards = Boolean(inlineOwner) || simple || sources.some(({ input }) => input && (input.role.kind === "algorithm" || !input.path.length));
    const outer = forwards || sources.some(({ deferred }) => deferred)
      ? callerSites(parent).filter((site) => !enclosingFn(site)?.equals(callee))
      : [];
    if (!simple || !outer.length || hasCallbackCaller.has(parent.key())) record(call, forward, evidence, validation);
    const next: Forward = { ...forward, sources, chain: [linkOf(parent), ...forward.chain], fn: parent };
    for (const site of outer) {
      const actual = scopeOf(await evaluateCall(site, next));
      if (forwards || actual.keyKind === "asymmetric" || actual.scope === "symmetric-safe") record(site, next, actual);
    }
    if (verifies && exactCall(call, callee) && provenGate(parent, call, "rejects")) {
      for (const site of callerSites(parent)) {
        if (!directlyImported(site, parent) || !propagatesAwait(site)) continue;
        const actual = scopeOf(await evaluateCall(site, next));
        // Validation proves the operation, not the key family of this invocation.
        if (actual.scope !== "symmetric-safe") record(site, next, { ...actual, keyKind: actual.keyKind ?? "unknown" }, true);
      }
    }
  };
  try {
    const calls = root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } });
    // Start at observed sinks. Unlike resolving calls one by one, this can find a caller
    // in another file even when there is no return-flow or definition edge for that call.
    const useKeys = new Set(uses.map(innerId));
    const useLines = new Set(uses.map(({ line }) => line));
    for (const call of calls) {
      if (!useLines.has(call.range().start.line + 1)) continue;
      const enclosing = enclosingFn(call);
      if (!enclosing) continue;
      const fn = inlineResultOwner(enclosing, call) ?? enclosing;
      const callers = callerSites(fn);
      if (!callers.length) continue;
      const modeled = await opOf(call);
      if (!modeled) continue;
      const inner = { ...loc(call), api: modeled.api };
      if (!useKeys.has(innerId(inner))) continue;
      const forward = await summarize(call, fn, modeled.op, inner);
      const verifies = Boolean(modeled.op.verification && fn.equals(enclosing) &&
        provenGate(fn, call, modeled.op.verification));
      for (const site of callers) await recordCall(site, fn, forward, verifies);
    }
  } catch {
    // Keep the sites found before an unsupported lookup.
  }
  const { reachOf } = cryptoInventory();
  const reachByCall = new Map<string, Reach>();
  const found: WrapperSite[] = [];
  for (const { site, call } of sites.values()) {
    if (site.scope !== "symmetric-safe") {
      const key = call.key();
      const reach = reachByCall.get(key) ?? await reachOf(call, ctx, entries, isTestPath);
      reachByCall.set(key, reach);
      site.reach = reach;
    }
    found.push(site);
  }
  return found;
}
