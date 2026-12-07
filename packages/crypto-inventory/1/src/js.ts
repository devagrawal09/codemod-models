import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, entryPoints, type FlowMeta } from "codemod/semantic";
import { type AlgorithmRule, type ApiContext, type ApiHit, type Arg, type Asset, type CryptoOp, type KeyTypeGuard, type LibrarySecurity, type Loc, type Resolution, type ValueTrace, securityFacts } from "@codemod-models/security-facts-1";
import { type Lit, literalKeys } from "./literals.ts";
import { ALGORITHM_ALLOWLIST, CURVES, PUBLIC_KEY_LITERAL, SIGNATURE_HEADER, lookup, tableOf } from "./vocab.ts";

/** One step of a trace or a reach, by place. */
export interface Hop extends Loc {
  kind: string;
  via?: string;
  name?: string | null;
}

/** Who calls the function around a use, and which of them something outside the code calls. */
export interface Reach {
  status: string;
  from: string;
  functions: (Loc & { name: string; via: string | null; root: boolean; entryPoint: string[] })[];
  /**
   * The entry points in reach, nearest first (up to 5), each with the chain of calls from it down to
   * the function around the use: `chain[0]` is the entry point, the last link is that function, and
   * each link's `callSite` is where it calls the next one.
   */
  entries: { reason: string[]; chain: (Loc & { name: string; callSite: Loc | null })[] }[];
}

/** A function a framework calls from outside (a route handler, a server action), by place: `scan`'s `entries` option. */
export interface EntryAt extends Loc {
  kind: string;
  label: string;
}

/** One classified call into a crypto library. */
export interface Use extends Loc {
  api: string;
  operation: string;
  callee: string | null;
  resolution: { status: string; module?: string; imported?: string; via?: string; definedAt?: Loc; declKind?: string; name?: string };
  function: string | null;
  family: string;
  algorithm: string | null;
  parameters: string | null;
  key_bits: number | null;
  protocol: string | null;
  algorithmSource: { how: string; trace?: ValueTrace; guard?: { keyType: string | null; operator: string; at: Loc; matchedBy: string } | null; keyOrigin?: Loc & { api: string } };
  proposed: "confirmable" | "needs_validation" | "rejected" | "out_of_scope";
  blockers: string[];
  payload?: { status: string; origins: Hop[] };
  reach?: Reach;
}

/** A name that looks like crypto and resolved to nothing. Listed, never reported. */
export type Lookalike = Loc & { name: string; reason: string };
/** A public-key identifier or setting outside a classified call. Listed, never reported. */
export type Marker = Loc & { value: string; context: string };
/** A signature header: where it is declared, set or read, and the signer its value comes from. */
export interface HeaderFact extends Loc {
  header: string;
  constant: string | null;
  role: "declare" | "emit" | "read";
  declaredAt?: Loc | null;
  link?: { how: string; status: string; signers: (Loc & { api: string; algorithm: string | null })[] };
}

/** What one file gives an inventory. JSON. */
export interface FileScan {
  file: string;
  uses: Use[];
  headers: HeaderFact[];
  lookalikes: Lookalike[];
  markers: Marker[];
  notInApiTable: { api: string; line: number }[];
  models: string[];
}

/** Names that read as signing or encryption whatever they are. A call to one that is repository code is rejected by name; one that resolves to nothing is a lookalike. */
const LOOKALIKE = new Set(["sign", "verify", "encrypt", "decrypt", "signJwt", "verifyJwt", "signToken", "verifyToken", "verifySignature", "createSign", "createVerify", "generateKeyPair", "generateKeyPairSync"]);
const FN_KINDS = new Set(["function_declaration", "function_expression", "function", "arrow_function", "method_definition", "generator_function_declaration"]);
const DEFAULT_FUNCTION: Record<string, string> = { sign: "signature", verify: "signature", "jwt-sign": "signature", "jwt-verify": "signature", "cert-verify": "signature", "key-agreement": "key_exchange", kem: "key_exchange", encrypt: "public_key_encryption", decrypt: "public_key_encryption" };

/**
 * The API that made a value: `generateKeyPairSync()` and a property of its result
 * (`generateKey().privateKey`, a key pair's field) are both the key the call made.
 */
const makerOf = (api: string) => api.replace(/\(\)(\.[A-Za-z_$][\w$]*)*$/, "");
const dedupe = <T,>(items: T[]): T[] => [...new Map(items.map((item) => [JSON.stringify(item), item])).values()];
const byLoc = (a: Loc, b: Loc) => (a.file === b.file ? a.line - b.line : a.file < b.file ? -1 : 1);

/** The classifier of JavaScript and TypeScript files. It reads calls against the `crypto` facts of the libraries it is given. */
export function jsInventory() {
  const facts = securityFacts();
  const { loc, ident, strVal, numVal, named, args, unwrap, constValue, enclosingFn, resolveCall, calleeChain } = facts.syntax;
  const allow = (value: string | null): string | null => (value === null ? null : ALGORITHM_ALLOWLIST.test(value) ? value : "[not allowlisted]");
  const allowTrace = (trace: ValueTrace, extra: (value: string) => boolean = () => false): ValueTrace => ({ ...trace, values: trace.values.map((value) => (value !== null && extra(value) ? value : allow(value))) });

  const fnLabel = (fn: SgNode): string => {
    const name = ident(fn.field("name")?.text());
    if (name) return name;
    const parent = fn.parent();
    if (parent?.kind() === "variable_declarator") return ident(parent.field("name")?.text()) ?? "<anonymous>";
    if (parent?.kind() === "arguments") {
      const callee = ident(parent.parent()?.field("function")?.text());
      return callee ? `<callback of ${callee}>` : "<callback>";
    }
    return "<anonymous>";
  };

  const resolutionOf = (hit: ApiHit): Use["resolution"] => ({ status: "module", module: hit.library.library.modules[0] ?? hit.library.library.name, imported: hit.api, via: hit.via === "call" ? "import" : hit.via, definedAt: hit.definedAt ?? loc(hit.node) });
  const opOf = (hit: ApiHit): CryptoOp | null => hit.library.crypto?.find((fact) => facts.apiMatches(fact.api, hit.api)) ?? null;

  async function reachOf(call: SgNode, ctx: ApiContext, extra: readonly EntryAt[] = []): Promise<Reach> {
    const fn = enclosingFn(call);
    if (!fn) return { status: "top-level", from: "<module>", functions: [], entries: [] };
    try {
      const { callers } = callGraph(ctx.lookups.language);
      const reached = await crawl(callers, fn, { maxDepth: 6, maxSteps: 5_000 });
      let outside: ReturnType<typeof entryPoints> | null = null;
      try {
        outside = entryPoints(ctx.lookups.language);
      } catch {
        outside = null;
      }
      const extraAt = (node: SgNode) => {
        const at = loc(node);
        return extra.filter((entry) => entry.file === at.file && entry.line === at.line).map((entry) => `${entry.kind} ${entry.label}`);
      };
      const reasonsOf = (node: SgNode) => [...(outside ? (outside.get(node) ?? []).map((reason) => `${reason.kind} ${reason.label}`) : ["entryPoints error"]), ...extraAt(node)];
      const functions = [...reached].map(([node, edge]) => ({
        ...loc(node),
        name: fnLabel(node),
        via: edge ? (edge as { via?: string }).via ?? null : null,
        root: !callers.get(node)?.length,
        entryPoint: reasonsOf(node),
      }));
      // Breadth first: the nearest entry points come first. Each chain walks the edges back to `fn`.
      const entries: Reach["entries"] = [];
      for (const [node] of reached) {
        const reason = reasonsOf(node).filter((item) => item !== "entryPoints error");
        if (!reason.length) continue;
        const chain: Reach["entries"][number]["chain"] = [];
        let at: SgNode | null = node;
        for (let hops = 0; at && hops < 8; hops++) {
          const edge = reached.get(at) as { from?: SgNode; site?: SgNode } | null | undefined;
          chain.push({ ...loc(at), name: fnLabel(at), callSite: edge?.site ? loc(edge.site) : null });
          at = edge?.from ?? null;
        }
        entries.push({ reason, chain });
        if (entries.length >= 5) break;
      }
      return { status: functions.length > 1 ? "callers-found" : "no-callers", from: fnLabel(fn), functions: functions.sort(byLoc).slice(0, 40), entries };
    } catch (error) {
      return { status: `error: ${String(error).slice(0, 160)}`, from: fnLabel(fn), functions: [], entries: [] };
    }
  }

  async function payloadOf(node: SgNode | null, ctx: ApiContext): Promise<{ status: string; origins: Hop[] }> {
    if (!node) return { status: "absent", origins: [] };
    try {
      const reached = await crawl<FlowMeta>([ctx.lookups.flow.sources, ctx.lookups.flow.returns], node, { maxDepth: 12, maxSteps: 20_000 });
      const origins: Hop[] = [];
      for (const [reachedNode, edge] of reached) {
        if (!edge) continue;
        if (edge.boundary || edge.crossing === "out" || edge.kind === "call") origins.push({ ...loc(reachedNode), kind: edge.kind, via: edge.crossing ? `${edge.via} (${edge.crossing})` : edge.via, name: ident(edge.name) });
      }
      return { status: origins.length ? "resolved" : "no-origin", origins: dedupe(origins).sort(byLoc) };
    } catch (error) {
      return { status: `error: ${String(error).slice(0, 160)}`, origins: [] };
    }
  }

  /** A comparison of a key's type property with a literal, on the same binding as `key`, in a function around `at`. */
  function keyGuard(at: SgNode, key: SgNode | null, guards: readonly KeyTypeGuard[], ctx: ApiContext): Use["algorithmSource"]["guard"] {
    if (!key || !guards.length) return null;
    const { definition } = ctx.lookups;
    const decl = key.kind() === "variable_declarator" ? key : null;
    if (!decl && key.kind() !== "identifier") return null;
    const keyDef = decl ? null : definition.get(key)?.[0]?.node ?? null;
    const sameBinding = (objectDef: SgNode | null) => {
      if (!objectDef) return false;
      if (keyDef) return keyDef.equals(objectDef);
      return !!decl && (objectDef.equals(decl) || [objectDef, ...objectDef.ancestors()].some((ancestor) => ancestor.equals(decl)));
    };
    for (const fn of [at, ...at.ancestors()].filter((node) => FN_KINDS.has(String(node.kind())))) {
      for (const comparison of fn.findAll({ rule: { kind: "binary_expression" } })) {
        const left = comparison.field("left");
        const right = comparison.field("right");
        const [member, literal] = left?.kind() === "member_expression" ? [left, right] : [right, left];
        const guard = guards.find((candidate) => member?.kind() === "member_expression" && member.field("property")?.text() === candidate.property);
        if (!guard || !member) continue;
        const value = strVal(constValue(literal, definition));
        if (value === null) continue;
        const object = member.field("object");
        if (!sameBinding(object ? definition.get(object)?.[0]?.node ?? null : null)) continue;
        const operator = comparison.children().find((child) => !child.isNamed() && /^[!=]==?$/.test(child.text()))?.text() ?? "?";
        return { keyType: allow(value), operator, at: loc(comparison), matchedBy: "symbols.definition" };
      }
    }
    return null;
  }

  /** A guard inside the function that returns the key (`const key = assertEd25519(privateKey)`). */
  function guardInCallee(key: SgNode | null, guards: readonly KeyTypeGuard[], ctx: ApiContext): Use["algorithmSource"]["guard"] {
    if (!key || key.kind() !== "identifier" || !guards.length) return null;
    const { definition } = ctx.lookups;
    const keyDef = definition.get(key)?.[0]?.node;
    const decl = keyDef ? [keyDef, ...keyDef.ancestors()].find((ancestor) => ancestor.kind() === "variable_declarator") : null;
    const init = unwrap(decl?.field("value"));
    if (init?.kind() !== "call_expression" || init.field("function")?.kind() !== "identifier") return null;
    const fnDef = definition.get(init.field("function")!)?.[0]?.node;
    const fn = fnDef ? [fnDef, ...fnDef.ancestors()].find((ancestor) => FN_KINDS.has(String(ancestor.kind()))) ?? (fnDef.kind() === "variable_declarator" ? unwrap(fnDef.field("value")) : null) : null;
    if (!fn || !FN_KINDS.has(String(fn.kind()))) return null;
    const params = named(fn.field("parameters")).map((parameter) => parameter.field("pattern") ?? parameter.field("name") ?? parameter);
    for (const comparison of fn.findAll({ rule: { kind: "binary_expression" } })) {
      const left = comparison.field("left");
      const right = comparison.field("right");
      const [member, literal] = left?.kind() === "member_expression" ? [left, right] : [right, left];
      if (member?.kind() !== "member_expression" || !guards.some((guard) => member.field("property")?.text() === guard.property)) continue;
      const value = strVal(constValue(literal, definition));
      const object = member.field("object");
      if (value === null || object?.kind() !== "identifier") continue;
      if (!params.some((parameter) => parameter.kind() === "identifier" && parameter.text() === object.text())) continue;
      if (!fn.findAll({ rule: { kind: "return_statement" } }).some((statement) => unwrap(named(statement)[0])?.text() === object.text())) continue;
      const operator = comparison.children().find((child) => !child.isNamed() && /^[!=]==?$/.test(child.text()))?.text() ?? "?";
      return { keyType: allow(value), operator, at: loc(comparison), matchedBy: "symbols.definition → guard in the function that returns the key" };
    }
    return null;
  }

  const finish = (use: Use, op: CryptoOp | null) => {
    if (use.proposed !== "needs_validation") return;
    if (op?.managed) {
      if (!use.blockers.includes(op.managed)) use.blockers.push(op.managed);
      return;
    }
    if (use.family !== "unknown" && use.algorithm && use.function && typeof use.key_bits === "number") use.proposed = "confirmable";
    else if (use.family !== "unknown" && use.key_bits === null) use.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
  };

  const apply = (use: Use, asset: Asset) => {
    use.family = asset.family;
    use.algorithm = asset.algorithm;
    use.parameters = asset.parameters ?? use.parameters;
    use.key_bits = asset.key_bits ?? use.key_bits;
    if (asset.function) use.function = asset.function;
  };

  const describe = (arg: Arg): string => (typeof arg === "number" ? `argument ${arg + 1}` : "chain" in arg ? `${arg.chain}() ${[arg.option ?? []].flat().join(".") || `argument ${arg.arg + 1}`}` : `${[arg.option].flat().join(".")} of argument ${arg.arg + 1}`);

  /** Classify one hit by its fact. `marker` is set instead of a use when a managed key's algorithm is not a literal in reach. */
  async function classify(hit: ApiHit, op: CryptoOp, ctx: ApiContext, depth = 0): Promise<{ use: Use | null; chain: string[]; marker: Marker | null }> {
    const call = hit.node;
    const { definition } = ctx.lookups;
    const fnNode = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
    const library = hit.library.library.name;
    const use: Use = {
      ...loc(call),
      api: `${library}.${hit.api}`,
      operation: op.operation,
      callee: ident(fnNode?.text()),
      resolution: resolutionOf(hit),
      function: op.function ?? DEFAULT_FUNCTION[op.operation] ?? null,
      family: "unknown",
      algorithm: null,
      parameters: null,
      key_bits: null,
      protocol: op.protocol ?? null,
      algorithmSource: { how: "none" },
      proposed: "needs_validation",
      blockers: [],
    };
    const chain: string[] = [];
    if (op.scope === "symmetric") {
      use.proposed = "out_of_scope";
      use.family = "symmetric";
      use.algorithmSource = { how: op.note ?? "hash / MAC / symmetric / random API: outside a public-key inventory" };
      return { use, chain, marker: null };
    }
    const keyNode = op.key !== undefined ? facts.argNode(call, op.key, definition) : null;
    const keyValue = keyNode?.kind() === "object" ? facts.syntax.optionValue(keyNode, "key", definition) ?? keyNode : keyNode;
    let decided = false;
    let dynamic: string | null = null;
    for (const rule of op.algorithm ?? []) {
      if ("fixed" in rule) {
        apply(use, rule.fixed);
        use.algorithmSource = { how: `${library} fixes the algorithm` };
        decided = true;
      } else if ("protocol" in rule) {
        apply(use, rule.protocol);
        use.algorithmSource = { how: rule.why };
        decided = true;
      } else if ("from" in rule) {
        const table = tableOf(rule.names);
        const known = (value: string) => lookup(table, value) !== null;
        if (typeof rule.from === "object" && "chain" in rule.from) for (const chained of facts.syntax.chainCalls(call, rule.from.chain).all) chain.push(chained.key());
        const node = facts.argNode(call, rule.from, definition);
        if (!node) continue;
        const how = `${describe(rule.from)} of ${hit.api}`;
        const resolved = constValue(node, definition);
        const tableKey = (item: SgNode | null | undefined): string | null => {
          const value = item ? unwrap(constValue(item, definition) ?? item) : null;
          const keys = literalKeys(value as Lit | null);
          return keys.find((key) => lookup(table, key) !== null) ?? keys[0] ?? null;
        };
        if (resolved?.kind() === "array") {
          const values = named(resolved).map((item) => tableKey(item));
          const entries = values.map((value) => (value ? lookup(table, value) : null));
          use.algorithmSource = { how: `${how} (list of ${values.length})`, trace: { status: values.every((value) => value !== null) ? "literal" : "unresolved", values: values.map((value) => (value !== null && known(value) ? value : allow(value))), hops: [{ ...loc(resolved), kind: "array" }], terminals: [] } };
          if (values.length && entries.every((entry) => entry === "symmetric")) {
            use.family = "symmetric";
            use.algorithm = `symmetric (${values.join(", ")})`;
            use.proposed = "out_of_scope";
            return { use, chain, marker: null };
          }
          const assets = entries.filter((entry): entry is Asset => entry !== null && entry !== "symmetric");
          if (assets.length === entries.length && assets.length) {
            const sameSize = new Set(assets.map((asset) => `${asset.family}/${asset.key_bits}`)).size === 1;
            const sameFamily = new Set(assets.map((asset) => asset.family)).size === 1;
            if (assets.length === 1) apply(use, assets[0]!);
            else if (sameFamily) apply(use, { family: assets[0]!.family, algorithm: values.join(" or "), key_bits: sameSize ? assets[0]!.key_bits : null, function: assets[0]!.function });
            else use.blockers.push(`the allow-list names several algorithm families (${values.map((value) => value ?? "?").join(", ")}): the token header and the key decide`);
          } else use.blockers.push(values.length ? `the allow-list names several algorithm families (${values.map((value) => value ?? "?").join(", ")}): the token header and the key decide` : "empty algorithm list");
          decided = true;
          break;
        }
        const directKind = String(resolved?.kind());
        if (resolved && (directKind === "number" || directKind === "unary_expression" || directKind === "member_expression")) {
          const key = tableKey(resolved);
          const entry = key ? lookup(table, key) : null;
          use.algorithmSource = { how, trace: { status: key ? "literal" : "unresolved", values: [key && known(key) ? key : allow(key)], hops: [{ ...loc(resolved), kind: directKind }], terminals: [] } };
          if (entry === "symmetric") {
            use.family = "symmetric";
            use.algorithm = `symmetric (${key})`;
            use.proposed = "out_of_scope";
            return { use, chain, marker: null };
          }
          if (entry) {
            apply(use, entry);
            decided = true;
            break;
          }
        }
        const trace = await facts.traceValue(node, ctx.lookups);
        use.algorithmSource = { how, trace: allowTrace(trace, known) };
        const value = trace.values.length === 1 && (trace.status === "literal" || trace.status === "dataflow") ? trace.values[0] ?? null : null;
        const entry = value ? lookup(table, value) : null;
        if (entry === "symmetric") {
          use.family = "symmetric";
          use.algorithm = `symmetric (${value})`;
          use.proposed = "out_of_scope";
          return { use, chain, marker: null };
        }
        if (entry) {
          apply(use, entry);
          if (op.managed) use.algorithmSource.how = `public-key algorithm identifier ${JSON.stringify(value)} sent to a key-management service (${trace.status === "literal" ? "literal at the call" : "dataflow"})`;
          decided = true;
          break;
        }
        if (trace.status === "null") use.algorithmSource.how = `${how} is null: the key type decides`;
        else if (trace.status !== "absent") dynamic = value ? `value ${JSON.stringify(allow(value))} is not a public-key algorithm identifier this model knows` : `algorithm is ${trace.status}${trace.terminals.length ? `; it comes from ${trace.terminals.map((terminal) => `${terminal.kind}${terminal.name ? ` ${terminal.name}` : ""} at ${terminal.file}:${terminal.line}`).join(", ")}` : ""}`;
      } else if ("fromMaker" in rule) {
        const makerHit = hit.origin ? await facts.apiOfCall(hit.origin, ctx) : null;
        const makerOp = makerHit ? opOf({ ...makerHit, node: hit.origin! }) : null;
        if (!makerHit || !makerOp || depth > 3) continue;
        const made = (await classify({ ...makerHit, node: hit.origin! }, makerOp, ctx, depth + 1)).use;
        if (!made || made.proposed === "out_of_scope") continue;
        use.algorithmSource = { how: `method of the value made by ${made.api} at ${made.file}:${made.line}`, keyOrigin: { file: made.file, line: made.line, api: made.api } };
        use.protocol ??= made.protocol;
        if (hit.interprocedural) use.blockers.push(`the value reaches this call through a parameter; one caller passes ${made.algorithm ?? "a value"} made at ${made.file}:${made.line}, other callers may pass a different one`);
        else {
          apply(use, { family: made.family, algorithm: made.algorithm ?? "", parameters: made.parameters ?? undefined, key_bits: made.key_bits });
          if (!made.algorithm) use.algorithm = null;
          use.blockers.push(...made.blockers);
          decided = made.family !== "unknown";
        }
        if (decided) break;
      } else if ("fromKey" in rule) {
        const guards = hit.library.keyTypeGuards ?? [];
        const around = enclosingFn(call) ?? call;
        const guard = keyGuard(around, keyValue, guards, ctx) ?? guardInCallee(keyValue, guards, ctx) ?? (call.parent()?.kind() === "variable_declarator" ? keyGuard(around, call.parent(), guards, ctx) : null);
        if (guard) use.algorithmSource.guard = guard;
        const guardTable = guards[0] ? tableOf(guards[0].names) : null;
        const guarded = guard && guard.operator.startsWith("!") && guard.keyType && guardTable ? lookup(guardTable, guard.keyType) : null;
        if (guarded && guarded !== "symmetric") {
          apply(use, guarded);
          use.algorithmSource.how = "key-type guard on the same binding";
          decided = true;
          break;
        }
        const origin = keyValue ? await facts.valueApi(keyValue, ctx) : null;
        const originHit = origin?.origin ? { ...origin, api: makerOf(origin.api), node: origin.origin } : null;
        const originOp = originHit ? opOf(originHit) : null;
        if (originHit && originOp && originOp.operation === "keygen" && !originHit.node.equals(call) && depth < 3) {
          const made = (await classify(originHit, originOp, ctx, depth + 1)).use;
          if (made) use.algorithmSource.keyOrigin = { file: made.file, line: made.line, api: made.api };
          if (made && made.family !== "unknown" && made.proposed !== "out_of_scope") {
            if (origin!.interprocedural) {
              use.algorithmSource.how = `a caller passes a key generated at ${made.file}:${made.line} (${made.algorithm}); the key is a parameter here`;
              use.blockers.push("the key reaches this call through a parameter: one caller's key does not fix the algorithm for all callers");
            } else {
              apply(use, { family: made.family, algorithm: use.function === "signature" && made.family === "ECDSA" && made.parameters ? `ECDSA ${made.parameters}` : made.algorithm ?? made.family, parameters: made.parameters ?? undefined, key_bits: made.key_bits });
              use.algorithmSource.how = `key generated in code at ${made.file}:${made.line} (dataflow from the key argument)`;
              decided = true;
              break;
            }
          }
        }
      }
    }
    if (decided && use.key_bits === null && keyValue && !("managed" in op && op.managed) && depth < 3 && !use.algorithmSource.keyOrigin) {
      const origin = await facts.valueApi(keyValue, ctx);
      const originHit = origin?.origin && !origin.interprocedural ? { ...origin, api: makerOf(origin.api), node: origin.origin } : null;
      const originOp = originHit ? opOf(originHit) : null;
      if (originHit && originOp && originOp.operation === "keygen" && !originHit.node.equals(call)) {
        const made = (await classify(originHit, originOp, ctx, depth + 1)).use;
        const sameKind = made && (made.family === use.family || (["ECDSA", "ECDH"].includes(made.family) && ["ECDSA", "ECDH"].includes(use.family)));
        if (made && sameKind && made.key_bits !== null) {
          use.key_bits = made.key_bits;
          use.parameters ??= made.parameters;
          if (use.parameters && use.algorithm && !use.algorithm.includes(use.parameters) && use.family !== "RSA") use.algorithm = `${use.algorithm} ${use.parameters}`;
          use.algorithmSource.keyOrigin = { file: made.file, line: made.line, api: made.api };
          use.algorithmSource.how += `; key generated in code at ${made.file}:${made.line} (dataflow from the key argument)`;
        }
      }
    }
    if (op.managed && !decided) {
      const why = dynamic ?? "no algorithm argument: the key held by the service decides";
      return { use: null, chain, marker: { ...loc(call), value: `kms:${hit.api.split(".").pop()}`, context: `key-management call: ${why}. Listed, not a finding: only an exact public-key identifier reaching the call is one (policy)` } };
    }
    if (op.curve !== undefined) {
      const curve = strVal(constValue(facts.argNode(call, op.curve, definition), definition));
      const named_ = curve ? CURVES[curve] : undefined;
      if (named_) {
        use.parameters = named_.parameters;
        use.key_bits = named_.key_bits;
        if (use.algorithm && !use.algorithm.includes(named_.parameters)) use.algorithm = `${use.algorithm} ${named_.parameters}`;
      } else if (use.family === "ECDSA" && use.key_bits === null && !use.blockers.length) use.blockers.push("the curve is not a known name in code");
    }
    if (op.keySize !== undefined && use.key_bits === null) {
      const bits = numVal(constValue(facts.argNode(call, op.keySize, definition), definition));
      if (bits !== null) use.key_bits = bits;
      else if (use.family === "RSA" || use.family === "DSA" || use.family === "DH") use.blockers.push("the key size is not a number literal at the call");
    }
    if (!decided && dynamic) use.blockers.push(dynamic);
    if (!decided && !dynamic && use.family === "unknown" && op.note) use.blockers.push(op.note);
    if (!decided && !dynamic && use.family === "unknown" && !op.note && !use.blockers.length) use.blockers.push("the algorithm is not fixed at this call: the key or a value from outside decides");
    if (op.payload !== undefined) use.payload = await payloadOf(facts.argNode(call, op.payload, definition), ctx);
    finish(use, op);
    return { use, chain, marker: null };
  }

  /** Signature-header constants, and calls that set or read a header through them, linked to the signer by dataflow. */
  async function headerFacts(root: SgNode, uses: readonly Use[], ctx: ApiContext): Promise<HeaderFact[]> {
    const out: HeaderFact[] = [];
    const { definition } = ctx.lookups;
    for (const decl of root.findAll({ rule: { kind: "variable_declarator" } })) {
      const value = strVal(decl.field("value"));
      if (value && SIGNATURE_HEADER.test(value)) out.push({ header: value, constant: ident(decl.field("name")?.text()), role: "declare", ...loc(decl) });
    }
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      const callee = call.field("function");
      if (callee?.kind() !== "member_expression") continue;
      const method = callee.field("property")?.text() ?? "";
      const role = /^(header|setHeader|set|append)$/.test(method) ? "emit" : /^(get|getHeader)$/.test(method) ? "read" : null;
      if (!role) continue;
      const [nameArg, valueArg] = args(call);
      if (!nameArg) continue;
      let header: string | null = null;
      let declaredAt: Loc | null = null;
      if (nameArg.kind() === "string") header = strVal(nameArg);
      else if (nameArg.kind() === "identifier") {
        const def = definition.get(nameArg)?.[0];
        const decl = def ? [def.node, ...def.node.ancestors()].find((ancestor) => ancestor.kind() === "variable_declarator") : undefined;
        header = strVal(decl?.field("value"));
        declaredAt = def ? loc(def.node) : null;
      }
      if (!header || !SIGNATURE_HEADER.test(header)) continue;
      const fact: HeaderFact = { header, constant: nameArg.kind() === "identifier" ? ident(nameArg.text()) : null, role, ...loc(call), declaredAt };
      if (role === "emit") {
        const signers: (Loc & { api: string; algorithm: string | null })[] = [];
        if (valueArg) {
          try {
            const reached = await crawl([ctx.lookups.flow.sources, ctx.lookups.flow.returns], valueArg, { maxDepth: 25, maxSteps: 20_000 });
            for (const [node] of reached) {
              const at = loc(node);
              for (const use of uses) if (use.function === "signature" && use.operation === "sign" && use.file === at.file && use.line === at.line) signers.push({ file: use.file, line: use.line, api: use.api, algorithm: use.algorithm });
            }
          } catch {
            signers.length = 0;
          }
        }
        fact.link = signers.length ? { how: "dataflow(sources+returns) from the header value", status: "resolved", signers: dedupe(signers) } : { how: "dataflow", status: "unresolved", signers: [] };
      }
      out.push(fact);
    }
    return out;
  }

  /** Public-key identifiers written as string literals outside classified calls, unsafe settings a library documents, and constants named like key material. */
  function markersOf(root: SgNode, uses: readonly Use[], hits: readonly ApiHit[], ctx: ApiContext): Marker[] {
    const usedLines = new Set(uses.map((use) => use.line));
    const out: Marker[] = [];
    for (const literal of root.findAll({ rule: { kind: "string" } })) {
      const value = literal.text().slice(1, -1);
      if (value.length > 24 || !PUBLIC_KEY_LITERAL.test(value)) continue;
      const at = loc(literal);
      if (usedLines.has(at.line)) continue;
      const parent = literal.parent();
      const context = parent?.kind() === "pair" ? `value of \`${ident(parent.field("key")?.text().replace(/^["']|["']$/g, "")) ?? "?"}\`` : parent?.kind() === "literal_type" ? "type" : parent?.kind() === "arguments" ? "argument" : parent?.kind() === "array" ? "array element" : parent?.kind() === "binary_expression" ? "comparison" : parent?.kind() === "switch_case" ? "case" : String(parent?.kind() ?? "?");
      out.push({ ...at, value, context });
    }
    for (const hit of hits) {
      for (const fact of hit.library.switches ?? []) {
        if (!facts.apiMatches(fact.api, hit.api)) continue;
        const node = facts.argNode(hit.node, fact.arg, ctx.lookups.definition);
        if (node) out.push({ ...loc(node), value: [typeof fact.arg === "object" && "option" in fact.arg ? fact.arg.option : []].flat().flat().at(-1) ?? fact.concern, context: `${fact.concern} setting of ${hit.library.library.name}.${hit.api}` });
      }
    }
    for (const decl of root.findAll({ rule: { kind: "variable_declarator" } })) {
      const name = decl.field("name")?.text() ?? "";
      if (/^[A-Z0-9_]*(PUBLIC_KEY|PUBKEY|PRIVATE_KEY|SIGNING_KEY|VERIFY(ING)?_KEY)[A-Z0-9_]*$/.test(name) && decl.field("value")?.kind() === "string") out.push({ ...loc(decl), value: name, context: "constant named like key material (value not read)" });
    }
    return dedupe(out).slice(0, 60);
  }

  return {
    /** Every call in a file that reaches a crypto library, classified by that library's facts. */
    async scan(root: SgNode, ctx: ApiContext, options: { reach?: boolean; entries?: readonly EntryAt[] } = {}): Promise<FileScan | null> {
      const file = root.getRoot().relativeFilename();
      const hits = await facts.apiCalls(root, ctx);
      const uses: Use[] = [];
      const lookalikes: Lookalike[] = [];
      const markers: Marker[] = [];
      const notInApiTable: { api: string; line: number }[] = [];
      const claimed = new Set<string>();
      const seen = new Set<string>();
      for (const hit of hits) {
        seen.add(hit.node.key());
        if (!hit.library.crypto?.length) continue;
        if (claimed.has(hit.node.key())) continue;
        const op = opOf(hit);
        if (!op) {
          if (hit.via === "call" && !(hit.library.inert ?? []).some((api) => facts.apiMatches(api, hit.api))) notInApiTable.push({ api: `${hit.library.library.name}.${hit.api}`, line: loc(hit.node).line });
          continue;
        }
        const result = await classify(hit, op, ctx);
        for (const key of result.chain) claimed.add(key);
        if (result.marker) markers.push(result.marker);
        if (!result.use) continue;
        if (options.reach !== false && result.use.proposed !== "out_of_scope") result.use.reach = await reachOf(hit.node, ctx, options.entries);
        uses.push(result.use);
      }
      for (const call of root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
        if (seen.has(call.key())) continue;
        const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
        if (!fn) continue;
        const { root: head, members } = calleeChain(fn);
        const name = members.at(-1) ?? head?.text() ?? "";
        if (!LOOKALIKE.has(name)) continue;
        if (members.length >= 1) {
          lookalikes.push({ ...loc(call), name, reason: "method call on a value whose origin is not a modeled crypto library call in dataflow reach (no type information)" });
          continue;
        }
        const callee = resolveCall(call, ctx.lookups.definition, ctx.index.globals);
        const resolution = callee?.resolution as Resolution | undefined;
        if (resolution?.status === "local") {
          uses.push({ ...loc(call), api: `local:${name}`, operation: "none", callee: ident(fn.text()), resolution: { status: "local", definedAt: resolution.definedAt, declKind: resolution.declKind }, function: null, family: "unknown", algorithm: null, parameters: null, key_bits: null, protocol: null, algorithmSource: { how: "n/a" }, proposed: "rejected", blockers: [`\`${name}\` resolves to a declaration in this repository (${resolution.definedAt.file}:${resolution.definedAt.line}), not a crypto library`] });
        } else if (resolution?.status === "module") {
          if (!/^[./@~]/.test(resolution.module)) lookalikes.push({ ...loc(call), name, reason: `\`${name}\` comes from a module that is not a modeled crypto library` });
        } else lookalikes.push({ ...loc(call), name, reason: `callee did not resolve: ${resolution?.status === "unresolved" ? resolution.reason : "not a plain name"}` });
      }
      const headers = await headerFacts(root, uses, ctx);
      markers.push(...markersOf(root, uses, hits, ctx));
      const models = [...new Set(hits.filter((hit) => hit.library.crypto?.length).map((hit) => hit.library.library.name))];
      if (!uses.length && !headers.length && !lookalikes.length && !markers.length && !notInApiTable.length) return null;
      return JSON.parse(JSON.stringify({ file, uses: uses.sort(byLoc), headers, lookalikes, markers, notInApiTable, models })) as FileScan;
    },
    /** Whether a library set holds any crypto fact. */
    hasCrypto: (libraries: readonly LibrarySecurity[]): boolean => libraries.some((library) => (library.crypto?.length ?? 0) > 0),
  };
}

export type { AlgorithmRule };
