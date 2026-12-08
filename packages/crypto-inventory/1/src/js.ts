import type { SgNode } from "codemod/ast-grep";
import { callGraph, crawl, entryPoints, type FlowMeta } from "codemod/semantic";
import { type AlgorithmRule, type ApiContext, type ApiHit, type Arg, type Asset, type CryptoOp, type KeyTypeGuard, type LibrarySecurity, type Loc, type Resolution, type ValueTrace, securityFacts } from "@codemod-models/security-facts-1";
import { type LiteralShape, absentApplies, absentFillsSize, fixedApplies, literalKey, sizeDefault } from "./defaults.ts";
import { type Lit, literalKeys } from "./literals.ts";
import { jwkLiteral } from "./jwk.ts";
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

/** One classified call or key-material site. */
export interface Use extends Loc {
  column?: number;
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
  algorithmSource: { how: string; libraryDefault?: string; trace?: ValueTrace; guard?: { keyType: string | null; operator: string; at: Loc; matchedBy: string } | null; keyOrigin?: Loc & { api: string } };
  proposed: "confirmable" | "needs_validation" | "rejected" | "out_of_scope";
  blockers: string[];
  payload?: { status: string; origins: Hop[] };
  reach?: Reach;
}

/** A name that looks like crypto and resolved to nothing. Listed, never reported. */
export type Lookalike = Loc & { column?: number; name: string; reason: string };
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

  async function reachOf(call: SgNode, ctx: ApiContext, extra: readonly EntryAt[] = [], isTestPath?: (file: string) => boolean): Promise<Reach> {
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
      const tests: Reach["entries"] = [];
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
        if (isTestPath && chain.some((link) => isTestPath(link.file) || (link.callSite && isTestPath(link.callSite.file)))) {
          if (tests.length < 5) tests.push({ reason, chain });
          continue;
        }
        entries.push({ reason, chain });
        if (entries.length >= 5) break;
      }
      const callersFound = functions.slice(1);
      const roots = callersFound.filter((item) => item.root);
      // Some test-framework callbacks are represented by two caller nodes with edges in both
      // directions. They can have no graph root, even when all the observed callers are tests.
      const boundaries = roots.length ? roots : callersFound;
      const testOnly = isTestPath && !entries.length && boundaries.length > 0 && boundaries.every((item) => isTestPath(item.file));
      return { status: testOnly ? "test-only" : functions.length > 1 ? "callers-found" : "no-callers", from: fnLabel(fn), functions: functions.sort(byLoc).slice(0, 40), entries: testOnly ? tests : entries };
    } catch (error) {
      return { status: `error: ${String(error).slice(0, 160)}`, from: fnLabel(fn), functions: [], entries: [] };
    }
  }

  async function payloadOf(node: SgNode | null, ctx: ApiContext): Promise<{ status: string; origins: Hop[] }> {
    if (!node) return { status: "absent", origins: [] };
    try {
      const { contextSources, flow } = ctx.lookups;
      const reached = await crawl<FlowMeta>([flow.sources, flow.returns, ...(contextSources ? [contextSources] : [])], node, { maxDepth: 12, maxSteps: 20_000 });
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
    if (use.algorithmSource.libraryDefault) {
      if (!use.blockers.some((blocker) => /library default/i.test(blocker))) use.blockers.push("library default, not an explicit choice in this code");
    } else if (use.family !== "unknown" && use.algorithm && use.function && typeof use.key_bits === "number") use.proposed = "confirmable";
    else if (use.family !== "unknown" && use.key_bits === null) use.blockers.push("key size is not shown in code (decided by the key material, which is not read)");
  };

  const apply = (use: Use, asset: Asset) => {
    use.family = asset.family;
    use.algorithm = asset.algorithm;
    use.parameters = asset.parameters ?? use.parameters;
    use.key_bits = asset.key_bits ?? use.key_bits;
    if (asset.function) use.function = asset.function;
    if (use.proposed === "out_of_scope") use.proposed = "needs_validation";
  };

  const describe = (arg: Arg): string => (typeof arg === "number" ? `argument ${arg + 1}` : "chain" in arg ? `${arg.chain}() ${[arg.option ?? []].flat().join(".") || `argument ${arg.arg + 1}`}` : `${[arg.option].flat().join(".")} of argument ${arg.arg + 1}`);

  /** A node as the fields `literalKey` reads: a string, a number, a unary minus, or an enum member. A `const` is followed, including one `constValue` drops (a member or a unary). */
  function shapeOf(node: SgNode | null | undefined, definition: ApiContext["lookups"]["definition"], depth = 0): LiteralShape | null {
    const current = unwrap(node);
    if (!current || depth > 4) return null;
    if (current.kind() === "identifier" || current.kind() === "shorthand_property_identifier") {
      const followed = constValue(current, definition);
      if (followed) return shapeOf(followed, definition, depth + 1);
      const def = definition.get(current)?.[0];
      const decl = def ? [def.node, ...def.node.ancestors()].find((ancestor) => ancestor.kind() === "variable_declarator") : null;
      const lexical = decl?.parent();
      if (decl && lexical?.kind() === "lexical_declaration" && /^const\b/.test(lexical.text()) && decl.field("name")?.kind() === "identifier") {
        const value = unwrap(decl.field("value"));
        if (value) return shapeOf(value, definition, depth + 1);
      }
      return null;
    }
    if (current.kind() === "string" || current.kind() === "template_string") return { kind: "string", text: strVal(current) ?? "" };
    if (current.kind() === "number") return { kind: "number", text: current.text() };
    if (current.kind() === "unary_expression") {
      const operator = current.field("operator")?.text() ?? current.children().find((child) => !child.isNamed())?.text();
      const argument = current.field("argument") ?? named(current)[0] ?? null;
      return { kind: "unary_expression", operator, argument: argument ? shapeOf(argument, definition, depth + 1) : null };
    }
    if (current.kind() === "member_expression") return { kind: "member_expression", property: current.field("property")?.text() };
    if (current.kind() === "subscript_expression") {
      const index = current.field("index");
      return { kind: "subscript_expression", index: index ? shapeOf(index, definition, depth + 1) : null };
    }
    return null;
  }

  /** A string literal, or a number / enum member when the string read misses it (`-7`, `COSEALG.ES256`). */
  const itemId = (item: SgNode, definition: ApiContext["lookups"]["definition"]): string | null => strVal(constValue(item, definition)) ?? literalKey(shapeOf(item, definition));

  function directCryptoImport(call: SgNode, api: string, ctx: ApiContext): boolean {
    const fn = unwrap(call.field("function"));
    if (fn?.kind() !== "member_expression" && fn?.kind() !== "identifier") return false;
    const { definition } = ctx.lookups;
    const resolved = resolveCall(call, definition, ctx.index.globals);
    if (resolved?.path !== api || resolved.resolution.status !== "module" || resolved.resolution.via !== "import" ||
        !["node:crypto", "crypto"].includes(resolved.resolution.module)) return false;
    const defs = definition.get(resolved.root) ?? [];
    // Don't use callable values transformed in user code (e.g. promisify(createPrivateKey)).
    return defs.length === 1 && [defs[0]!.node, ...defs[0]!.node.ancestors()].some((node) => node.kind() === "import_statement");
  }

  /** Node's createPublicKey overload extracts the public half of a private KeyObject.
   * Prove that operand without inferring a KeyObject from a name, assertion, mutable binding or caller. */
  function privateKeyMaker(call: SgNode, ctx: ApiContext): SgNode | null {
    const file = loc(call).file;
    let value = unwrap(args(call)[0]);
    for (let aliases = 0; value && aliases <= 4; aliases++) {
      if (value.kind() === "call_expression") return directCryptoImport(value, "createPrivateKey", ctx) ? value : null;
      if (value.kind() !== "identifier") return null;
      const defs = ctx.lookups.definition.get(value) ?? [];
      if (defs.length !== 1) return null;
      const def = defs[0]!.node;
      const decl = [def, ...def.ancestors()].find((node) => node.kind() === "variable_declarator");
      const binding = decl?.field("name");
      const parent = decl?.parent();
      if (binding?.kind() !== "identifier" || !binding.equals(def) || loc(binding).file !== file ||
          parent?.kind() !== "lexical_declaration" || parent.children()[0]?.kind() !== "const") return null;
      value = unwrap(decl?.field("value"));
    }
    return null;
  }

  /** Classify one hit by its fact. `marker` is set instead of a use when a managed key's algorithm is not a literal in reach. */
  async function classify(hit: ApiHit, op: CryptoOp, ctx: ApiContext, depth = 0): Promise<{ use: Use | null; chain: string[]; marker: Marker | null }> {
    const call = hit.node;
    const { definition } = ctx.lookups;
    const fnNode = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
    const library = hit.library.library.name;
    const use: Use = {
      ...loc(call),
      column: call.range().start.column + 1,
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
    const rules = op.algorithm ?? [];
    const optionPassed = rules.some((rule) => "from" in rule && !!facts.argNode(call, rule.from, definition));
    const dropDefault = () => {
      delete use.algorithmSource.libraryDefault;
    };
    const pinDefault = (note: string) => {
      const text = use.algorithmSource.libraryDefault ? `${use.algorithmSource.libraryDefault}; ${note}` : note;
      use.algorithmSource = { ...use.algorithmSource, how: `library default: ${text}`, libraryDefault: text };
    };
    for (const rule of rules) {
      if ("absent" in rule) {
        if (!absentApplies(rule.absent.some((arg) => !!facts.argNode(call, arg, definition)))) continue;
        const listed = new Set(rule.absent.map((arg) => JSON.stringify(arg)));
        const otherOption = rules.some((other) => "from" in other && !listed.has(JSON.stringify(other.from)) && !!facts.argNode(call, other.from, definition));
        if (otherOption) continue;
        const fromArgs = rules.flatMap((other) => ("from" in other ? [other.from] : []));
        if (absentFillsSize(rule.absent, fromArgs)) continue;
        const note = rule.note ?? "none of the listed arguments is passed";
        if (rule.default === "symmetric") {
          use.family = "symmetric";
          use.algorithm = "symmetric";
          use.proposed = "out_of_scope";
          pinDefault(note);
          decided = true;
          continue;
        }
        apply(use, rule.default);
        pinDefault(note);
        decided = true;
      } else if ("fixed" in rule) {
        if (!fixedApplies(optionPassed) || use.algorithmSource.libraryDefault) continue;
        dropDefault();
        apply(use, rule.fixed);
        use.algorithmSource = { ...use.algorithmSource, how: `${library} fixes the algorithm` };
        decided = true;
      } else if ("protocol" in rule) {
        dropDefault();
        apply(use, rule.protocol);
        use.algorithmSource = { ...use.algorithmSource, how: rule.why };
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
          // literalKeys tries `-7`, `COSEALG.ES256` and `ES256` and prefers a table hit. itemId follows a const that constValue drops, and a subscript.
          const values = named(resolved).map((item) => {
            const fromKeys = tableKey(item);
            const fromShape = itemId(item, definition);
            if (fromKeys && lookup(table, fromKeys) !== null) return fromKeys;
            if (fromShape && lookup(table, fromShape) !== null) return fromShape;
            return fromKeys ?? fromShape;
          });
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
        const direct = strVal(resolved ?? node) !== null ? null : (tableKey(resolved ?? node) ?? literalKey(shapeOf(resolved ?? node, definition)));
        if (direct !== null) {
          const directEntry = lookup(table, direct);
          use.algorithmSource = { how, trace: { status: "literal", values: [known(direct) ? direct : allow(direct)], hops: [{ ...loc(resolved ?? node), kind: "literal" }], terminals: [] } };
          if (directEntry === "symmetric") {
            use.family = "symmetric";
            use.algorithm = `symmetric (${direct})`;
            use.proposed = "out_of_scope";
            return { use, chain, marker: null };
          }
          if (directEntry) {
            apply(use, directEntry);
            if (op.managed) use.algorithmSource.how = `public-key algorithm identifier ${JSON.stringify(direct)} sent to a key-management service (literal at the call)`;
            decided = true;
            break;
          }
          dynamic = `value ${JSON.stringify(allow(direct))} is not a public-key algorithm identifier this model knows`;
          continue;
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
        if (!made) continue;
        if (made.proposed === "out_of_scope") {
          if (made.algorithmSource.libraryDefault && made.family === "symmetric") {
            use.family = "symmetric";
            use.algorithm = made.algorithm;
            use.proposed = "out_of_scope";
            use.algorithmSource = { how: `library default from ${made.api}: ${made.algorithmSource.libraryDefault}`, libraryDefault: made.algorithmSource.libraryDefault, keyOrigin: { file: made.file, line: made.line, api: made.api } };
            decided = true;
            break;
          }
          continue;
        }
        use.algorithmSource = { how: `method of the value made by ${made.api} at ${made.file}:${made.line}`, keyOrigin: { file: made.file, line: made.line, api: made.api }, ...(made.algorithmSource.libraryDefault ? { libraryDefault: made.algorithmSource.libraryDefault } : {}) };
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
          dropDefault();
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
              dropDefault();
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
    if (!use.algorithmSource.libraryDefault && use.family !== "unknown" && use.family !== "symmetric") {
      const fromArgs = rules.flatMap((other) => ("from" in other ? [other.from] : []));
      const fill = sizeDefault(
        { family: use.family, key_bits: use.key_bits, parameters: use.parameters },
        rules.flatMap((rule) =>
          "absent" in rule && rule.default !== "symmetric" && absentFillsSize(rule.absent, fromArgs)
            ? [{ family: rule.default.family, key_bits: rule.default.key_bits, parameters: rule.default.parameters, note: rule.note, passed: rule.absent.some((arg) => !!facts.argNode(call, arg, definition)) }]
            : [],
        ),
      );
      if (fill) {
        if (fill.key_bits !== null) use.key_bits = fill.key_bits;
        if (fill.parameters) {
          use.parameters = fill.parameters;
          if (use.algorithm && !use.algorithm.includes(fill.parameters)) use.algorithm = `${use.algorithm} ${fill.parameters}`;
        }
        pinDefault(fill.note);
        decided = true;
      }
    }
    if (op.managed && !decided) {
      const why = dynamic ?? "no algorithm argument: the key held by the service decides";
      return { use: null, chain, marker: { ...loc(call), value: `kms:${hit.api.split(".").pop()}`, context: `key-management call: ${why}. Listed, not a finding: only an exact public-key identifier reaching the call is one (policy)` } };
    }
    if (op.curve !== undefined) {
      const curveNode = facts.argNode(call, op.curve, definition);
      const curve = strVal(constValue(curveNode, definition));
      const named_ = curve ? CURVES[curve] : undefined;
      if (named_) {
        use.parameters = named_.parameters;
        use.key_bits = named_.key_bits;
        if (use.algorithm && !use.algorithm.includes(named_.parameters)) use.algorithm = `${use.algorithm} ${named_.parameters}`;
        dropDefault();
      } else if (curveNode && use.algorithmSource.libraryDefault && (use.family === "ECDSA" || use.family === "ECDH")) {
        use.parameters = null;
        use.key_bits = null;
        dropDefault();
        if (!use.blockers.length) use.blockers.push("the curve is not a known name in code");
      } else if (use.family === "ECDSA" && use.key_bits === null && !use.blockers.length) use.blockers.push("the curve is not a known name in code");
    }
    if (op.keySize !== undefined) {
      const sizeNode = facts.argNode(call, op.keySize, definition);
      const bits = numVal(constValue(sizeNode, definition));
      if (bits !== null) use.key_bits = bits;
      else if (sizeNode && use.key_bits !== null && use.algorithmSource.libraryDefault) {
        use.key_bits = null;
        if (use.family === "RSA" || use.family === "DSA" || use.family === "DH") use.blockers.push("the key size is not a number literal at the call");
      } else if (use.key_bits === null && (use.family === "RSA" || use.family === "DSA" || use.family === "DH")) use.blockers.push("the key size is not a number literal at the call");
    }
    const extraction = library === "node:crypto" && hit.api === "createPublicKey" && directCryptoImport(call, "createPublicKey", ctx)
      ? privateKeyMaker(call, ctx)
      : null;
    if (extraction) {
      const origin = loc(extraction);
      use.operation = "key-export";
      use.algorithmSource = {
        ...use.algorithmSource,
        how: `derives the public key from the private KeyObject created at ${origin.file}:${origin.line}`,
        keyOrigin: { ...origin, api: "node:crypto.createPrivateKey" },
      };
    }
    if (!decided && dynamic) use.blockers.push(dynamic);
    if (!decided && !dynamic && use.family === "unknown" && op.note) {
      use.blockers.push(extraction
        ? `${use.algorithmSource.how}; the key material decides the algorithm and size`
        : op.note);
    }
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
    /** Modeled crypto calls and asymmetric JWK object literals. */
    async scan(root: SgNode, ctx: ApiContext, options: { reach?: boolean; entries?: readonly EntryAt[]; isTestPath?: (file: string) => boolean } = {}): Promise<FileScan | null> {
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
        if (options.reach !== false && result.use.proposed !== "out_of_scope") result.use.reach = await reachOf(hit.node, ctx, options.entries, options.isTestPath);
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
          lookalikes.push({ ...loc(call), column: call.range().start.column + 1, name, reason: "method call on a value whose origin is not a modeled crypto library call in dataflow reach (no type information)" });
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
      for (const node of root.findAll({ rule: { kind: "object" } })) {
        const use = jwkLiteral(node);
        if (!use) continue;
        if (options.reach !== false) use.reach = await reachOf(node, ctx, options.entries, options.isTestPath);
        uses.push(use);
      }
      markers.push(...markersOf(root, uses, hits, ctx));
      const models = [...new Set(hits.filter((hit) => hit.library.crypto?.length).map((hit) => hit.library.library.name))];
      if (!uses.length && !headers.length && !lookalikes.length && !markers.length && !notInApiTable.length) return null;
      return JSON.parse(JSON.stringify({ file, uses: uses.sort(byLoc), headers, lookalikes, markers, notInApiTable, models })) as FileScan;
    },
    reachOf,
    /** Whether a library set holds any crypto fact. */
    hasCrypto: (libraries: readonly LibrarySecurity[]): boolean => libraries.some((library) => (library.crypto?.length ?? 0) > 0),
  };
}

export type { AlgorithmRule };
