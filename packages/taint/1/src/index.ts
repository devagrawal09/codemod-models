import type { SgNode } from "codemod/ast-grep";
import { crawl, type FlowMeta } from "codemod/semantic";
import { type CallOnPath, flowSummaries } from "./summary.ts";
import { type ApiContext, type Evidence, type FieldCallback, type FieldOwner, type FrameworkSecurity, type LibrarySecurity, type Loc, type SinkHit, type SinkKind, type SourceHit, type SourceKind, securityFacts } from "@codemod-models/security-facts-1";

/** A sink at a call to a function of the repository (`helperSinks()`): `inside` is the library sink the argument reaches. */
export type HelperSinkHit = SinkHit & { inside: Loc };

/** What the analysis decided about one sink argument. */
export type FlowVerdict = "tainted" | "sanitized" | "needs_review" | "unknown";

/** One sink argument and what reaches it. JSON, so a `forEachFile` callback can return it. */
export interface Flow extends Loc {
  rule: string;
  verdict: FlowVerdict;
  /**
   * The sink. `inside` is set on a helper sink (`helperSinks()`): the call is to a function of the repository, and
   * `inside` is the library sink in it (through any further functions) that the argument reaches.
   */
  sink: { api: string; kind: SinkKind; variant: string | null; library: string; inside?: Loc };
  /** Where the untrusted value is first read, when one reaches the sink. */
  source: (Loc & { kind: SourceKind; label: string }) | null;
  /** Calls the value passes through that the analysis cannot see into, by name. */
  through: readonly string[];
  why: string;
  /**
   * What a `needs_review` or `sanitized` verdict rests on when it is not a model's sanitizer: `check` (a
   * condition on the value), `opaque` (a call the analysis cannot see into), `allow-list` (a `replace` that
   * keeps an allow-list of characters), `name` (a field the sender picks as one file name), `field` (a field
   * a library builds through a function with a check), `server-field` (a field the server sets).
   */
  basis?: "check" | "opaque" | "allow-list" | "name" | "field" | "server-field" | "some-paths";
  evidence: readonly Evidence[];
}

/** The rule a sink kind is reported under. */
export const RULES: Record<SinkKind, string> = {
  sql: "sql-injection",
  nosql: "nosql-injection",
  command: "command-injection",
  path: "path-traversal",
  url: "ssrf",
  html: "xss",
  code: "code-injection",
  redirect: "open-redirect",
  deserialize: "insecure-deserialization",
  log: "log-injection",
};

/** Who decides a request field, as `requestFields()` reads a repository's configurations: a library's owner, or `checked` (a function with a check builds it). */
export type FieldVerdict = FieldOwner | "checked";

const FIELD_RANK: Record<FieldVerdict, number> = { client: 4, checked: 3, "client-name": 2, server: 1, absent: 0 };

/** The worse of two field verdicts: merged over configurations, a field is the server's only when every configuration says so. */
export const worseField = (a: FieldVerdict | undefined, b: FieldVerdict): FieldVerdict => (a === undefined || FIELD_RANK[b] > FIELD_RANK[a] ? b : a);

/** One configuration of a library that puts fields on the request, and who decides each. JSON. */
export interface FieldConfig extends Loc {
  library: string;
  api: string;
  /** By path under the request member: `file.path`. */
  owners: Record<string, FieldVerdict>;
  /** What could not be read, when the configuration is not in reach. */
  note?: string;
}

/** What `flows()` reads a file against. */
export interface FlowOptions {
  ctx: ApiContext;
  frameworks: readonly FrameworkSecurity[];
  /** How many edges back from a sink the crawl goes. Default 40. */
  maxDepth?: number;
  /**
   * Who decides fields under the request members a framework marks as input, by dotted path (`file.path`),
   * merged over every configuration in the repository (`requestFields()`). A `server` or `absent` field is
   * not input; a `client-name` field that reaches a path sink, and a `checked` field, are `needs_review`.
   */
  fields?: Record<string, FieldVerdict>;
}

type Reached = Awaited<ReturnType<typeof crawl<FlowMeta>>>;

const FIXED_HOST = /^https?:\/\/[^/?#$\s]+[/?#]/;
/** Programs that read their next argument as a command line: an argv call that starts one is a shell call. */
const SHELLS = /^(.*\/)?(sh|bash|zsh|dash|ksh|ash|cmd|cmd\.exe|powershell|powershell\.exe|pwsh)$/;
const SHELL_FLAGS = /^(-c|-lc|-ic|\/c|\/C|-Command|-command)$/;
const LITERAL_KINDS = new Set(["string", "number", "true", "false", "null", "undefined", "regex"]);
/** A regex that is one negated character class, optionally repeated: `[^a-zA-Z0-9.]`, `[^\w-]+`. */
const NEGATED_CLASS = /^\[\^((?:\\.|[^\]\\])+)\][+*]?$/;
/** A regex that is one character class, optionally repeated: `[\\/:*?"<>|]`. */
const POSITIVE_CLASS = /^\[(?!\^)((?:\\.|[^\]\\])+)\][+*]?$/;
/** Characters a shell gives a meaning to, and whitespace. */
const SHELL_META = " \t\n\r;&|$`'\"\\<>(){}[]*?!~#";
const SEPARATOR = /[/\\]/;
const FN_LIKE = new Set(["arrow_function", "function_expression", "function", "function_declaration", "method_definition"]);
/** A replacement that adds a separator, or reinserts what was matched (`$&`, `$1`). */
const SEPARATOR_OR_GROUP = /[/\\$]/;
/** String methods that can take part of a joined value back out. */
const CUTS = /^(split|slice|substring|substr|replace|replaceAll|match|matchAll|at|charAt)$/;

/**
 * Taint analysis over the engine's dataflow. It knows no library and no framework: sinks,
 * sources and sanitizers arrive as facts.
 *
 * ```ts
 * const facts = securityFacts();
 * const ctx = facts.context(libraries, "typescript");
 * const sinks = facts.sinkHits(await facts.apiCalls(root, ctx), ctx, root, frameworks);
 * const flows = await taint().flows(sinks, { ctx, frameworks });
 * ```
 */
export function taint() {
  const facts = securityFacts();
  const { loc, ident, strVal, unwrap, named, enclosingFn, constValue } = facts.syntax;
  const sourceCache = new Map<string, Map<string, SourceHit>>();

  const sourcesOf = (node: SgNode, frameworks: readonly FrameworkSecurity[]): Map<string, SourceHit> => {
    const file = node.getRoot();
    const name = file.filename();
    let found = sourceCache.get(name);
    if (!found) {
      found = new Map();
      for (const framework of frameworks) for (const hit of framework.sources(file.root())) if (!found.has(hit.node.key())) found.set(hit.node.key(), hit);
      sourceCache.set(name, found);
    }
    return found;
  };

  const literalOnly = (node: SgNode | null): boolean => {
    const value = unwrap(node);
    if (!value) return true;
    if (LITERAL_KINDS.has(value.kind())) return true;
    if (value.kind() === "template_string") return !value.text().includes("${");
    if (value.kind() === "array" || value.kind() === "object") return named(value).every((child) => literalOnly(child.kind() === "pair" ? child.field("value") : child));
    if (value.kind() === "binary_expression") return named(value).every((child) => literalOnly(child));
    return false;
  };

  /** The nodes from a reached node back to the crawl's start. */
  const pathOf = (reached: Reached, from: SgNode): SgNode[] => {
    const path: SgNode[] = [];
    for (let current: SgNode | undefined = from; current && path.length < 400; ) {
      path.push(current);
      current = reached.get(current)?.from;
    }
    return path;
  };

  /**
   * Which untrusted member of a container the path reads first, or null when it reads another one. With
   * `fields`, a field read under that member (`file`, then `path`; an index or key between is skipped)
   * says who decides the value.
   */
  const memberRead = (path: SgNode[], members: Record<string, SourceKind>, fields?: Record<string, FieldVerdict>): { kind: SourceKind; node: SgNode; name: string; owner?: FieldVerdict } | null => {
    const reads: { name: string; node: SgNode }[] = [];
    let stopped = false;
    for (const node of path.slice(1)) {
      let name: string | null = null;
      if (node.kind() === "member_expression") name = node.field("property")?.text() ?? null;
      else if (node.kind() === "subscript_expression") name = strVal(node.field("index"));
      else if (node.kind() === "shorthand_property_identifier_pattern") name = node.text();
      else if (node.kind() === "pair_pattern") name = node.field("key")?.text() ?? null;
      else if (node.kind() === "call_expression") {
        const callee = unwrap(node.field("function"));
        name = callee?.kind() === "member_expression" ? callee.field("property")?.text() ?? null : null;
        if (name === null) {
          stopped = true;
          break;
        }
      }
      if (name !== null) reads.push({ name, node });
    }
    if (stopped && reads.length === 0) return null;
    let dotted = "";
    for (let index = 0; index < reads.length && index < 3; index++) {
      const { name, node } = reads[index]!;
      dotted = dotted ? `${dotted}.${name}` : name;
      const kind = members[dotted];
      if (kind) {
        if (fields?.[dotted]) return { kind, node, name: dotted, owner: fields[dotted] };
        for (const next of fields ? reads.slice(index + 1, index + 3) : []) {
          const owner = fields![`${dotted}.${next.name}`];
          if (owner) return { kind, node: next.node, name: `${dotted}.${next.name}`, owner };
        }
        return { kind, node, name: dotted };
      }
      if (!Object.keys(members).some((key) => key.startsWith(`${dotted}.`))) return null;
    }
    return null;
  };

  /**
   * A character-class replace, `x.replace(/[^allowed]/g, "_")` (an allow-list) or `x.replace(/[\\/]/g, "_")`
   * (a deny-list), read for one sink kind. Path: `safe` when neither a separator nor `.` can remain, `name`
   * when no separator can remain but `.` can (the whole value can still be `..`). Command: `safe` when an
   * allow-list keeps no whitespace and no shell metacharacter. Null for anything else: another pattern, no
   * `g` flag, a replacement that is not a literal or adds what the class removes or reinserts the match (`$`).
   */
  const allowListReplace = (call: SgNode, kind: SinkKind = "path"): "safe" | "name" | null => {
    if (call.kind() !== "call_expression" || (kind !== "path" && kind !== "command")) return null;
    const callee = unwrap(call.field("function"));
    const method = callee?.kind() === "member_expression" ? callee.field("property")?.text() : null;
    if (method !== "replace" && method !== "replaceAll") return null;
    const [pattern, replacement] = facts.syntax.args(call);
    const regex = unwrap(pattern);
    if (regex?.kind() !== "regex") return null;
    const body = regex.field("pattern")?.text() ?? "";
    const flags = regex.field("flags")?.text() ?? "";
    const text = strVal(unwrap(replacement));
    if (!flags.includes("g") || text === null || text.includes("$")) return null;
    const negated = NEGATED_CLASS.exec(body);
    const positive = negated ? null : POSITIVE_CLASS.exec(body);
    let cls: RegExp;
    try {
      cls = new RegExp(`[${(negated ?? positive)?.[1] ?? "]"}]`, flags.replace(/[gy]/g, ""));
    } catch {
      return null;
    }
    if (!negated && !positive) return null;
    if (kind === "command") {
      if (!negated) return null;
      return [...SHELL_META].some((char) => cls.test(char) || text.includes(char)) ? null : "safe";
    }
    if (SEPARATOR.test(text)) return null;
    if (negated) {
      if (cls.test("/") || cls.test("\\")) return null;
      return cls.test(".") || text.includes(".") ? "name" : "safe";
    }
    if (!cls.test("/") || !cls.test("\\")) return null;
    return cls.test(".") && !text.includes(".") ? "safe" : "name";
  };

  type Cleaning = { level: "all" | "some" | "tests" | "none"; evidence: Evidence[] };
  const NONE: Cleaning = { level: "none", evidence: [] };

  /**
   * What a function of the repository does to the value at parameter `param`, read from its flow summary
   * against the library models for one sink kind: a cleaner on every path (`all`), on some paths only
   * (`some`), only tests that can end it early (`tests`), or nothing. A call to another function of the
   * repository is read through that function's own summary, so cleaners compose; a function already being
   * read (recursion) counts as nothing.
   */
  const cleaning = async (fn: SgNode, param: number, kind: SinkKind, ctx: ApiContext, visiting: Set<string>): Promise<Cleaning> => {
    const key = `${fn.key()}#${param}`;
    if (visiting.has(key) || visiting.size > 8) return NONE;
    visiting.add(key);
    const summary = await flowSummaries(ctx).of(fn);
    const p = summary.params.find((candidate) => candidate.index === param);
    if (!p || p.reaches === "none") return NONE;
    return judge(fn, summary.name, p.name, p.every, p.some, p.tests, p.reaches === "all", kind, ctx, visiting);
  };

  /** The meaning of a parameter's routes (toward the return, or toward a sink inside) for one sink kind. */
  const judge = async (fn: SgNode, fnName: string, paramName: string, every: CallOnPath[], some: CallOnPath[], tests: { condition: SgNode; exit: string }[], reachesAll: boolean, kind: SinkKind, ctx: ApiContext, visiting: Set<string>): Promise<Cleaning> => {
    const summaries = flowSummaries(ctx);
    const summary = { name: fnName };
    const p = { name: paramName, every, some, tests, reaches: reachesAll ? "all" : "some" };
    const at = (node: SgNode, note: string): Evidence => ({ ...loc(node), role: "hop", note, by: "dataflow" });
    const cleans = async (on: CallOnPath): Promise<Cleaning> => {
      const kept = allowListReplace(on.call, kind);
      if (kept === "safe" || (kept === "name" && joinedToText(on.after))) return { level: "all", evidence: [at(on.call, `\`${summary.name}\`: a character-class replace that leaves nothing unsafe for ${kind}, on the way from \`${p.name}\` to the return`)] };
      const ref = await facts.apiOfCall(on.call, ctx);
      if (ref?.library.sanitizers?.some((fact) => facts.apiMatches(fact.api, ref.api) && fact.for.includes(kind))) return { level: "all", evidence: [at(on.call, `\`${summary.name}\`: ${ref.library.library.name}.${ref.api}, a sanitizer for ${kind}, on the way from \`${p.name}\` to the return`)] };
      const callee = summaries.calleeOf(on.call);
      if (callee && on.arg >= 0) {
        const inner = await cleaning(callee, on.arg, kind, ctx, visiting);
        if (inner.level !== "none") return { level: inner.level, evidence: [at(on.call, `\`${summary.name}\` passes \`${p.name}\` to \`${callName(on.call)}\``), ...inner.evidence] };
      }
      return NONE;
    };
    const fromEvery: Cleaning[] = [];
    for (const on of p.every) {
      const result = await cleans(on);
      if (result.level === "all") return { level: p.reaches === "all" ? "all" : "some", evidence: [...result.evidence, ...(p.reaches === "all" ? [] : [at(fn, `\`${summary.name}\`: \`${p.name}\` reaches only some of its returns`)])] };
      fromEvery.push(result);
    }
    const partly = fromEvery.find((result) => result.level === "some");
    if (partly) return partly;
    for (const on of p.some) {
      const result = await cleans(on);
      if (result.level === "all" || result.level === "some") return { level: "some", evidence: [...result.evidence, at(on.call, `\`${summary.name}\`: this call is on some paths from \`${p.name}\` to the return, not all`)] };
    }
    if (p.tests.length) return { level: "tests", evidence: p.tests.slice(0, 3).map((test) => ({ ...loc(test.condition), role: "check", note: `\`${summary.name}\`: a test on \`${p.name}\` that can ${test.exit} before the return`, by: "syntax" })) };
    return fromEvery.find((result) => result.level === "tests") ?? NONE;
  };

  /**
   * Whether the value, further along the path, is joined to literal text that keeps it from being a whole
   * path segment (`id + "-" + name`: the text has a character other than `.` and no separator), with no
   * string call after that which could cut it out again.
   */
  const joinedToText = (rest: SgNode[]): boolean => {
    const keeps = (value: string | null) => value !== null && /[^.]/.test(value) && !SEPARATOR.test(value);
    const edge = (node: SgNode | null | undefined, side: "left" | "right"): SgNode | null => {
      let current = unwrap(node);
      while (current?.kind() === "binary_expression") current = unwrap(current.field(side));
      return current;
    };
    for (let index = 0; index < rest.length; index++) {
      const node = rest[index]!;
      const parent = node.parent();
      let joined = false;
      if (parent?.kind() === "binary_expression" && parent.field("operator")?.text() === "+") {
        const left = parent.field("left");
        joined = left?.equals(node) ? keeps(strVal(edge(parent.field("right"), "left"))) : keeps(strVal(edge(left, "right")));
      } else if (parent?.kind() === "template_substitution") {
        const before = parent.prev();
        const after = parent.next();
        joined = (before?.kind() === "string_fragment" && keeps(before.text())) || (after?.kind() === "string_fragment" && keeps(after.text()));
      }
      if (!joined) continue;
      return !rest.slice(index + 1).some((later) => {
        const call = unwrap(later);
        const fn = call?.kind() === "call_expression" ? unwrap(call.field("function")) : null;
        return fn?.kind() === "member_expression" && CUTS.test(fn.field("property")?.text() ?? "");
      });
    }
    return false;
  };

  const callName = (call: SgNode): string => {
    const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
    return ident(fn?.text()) ?? fn?.field("property")?.text() ?? "<call>";
  };

  /** A check on a value of the path that runs before the sink in the sink's own function, or null. */
  const checkBefore = (sink: SgNode, path: SgNode[]): SgNode | null => {
    const fn = enclosingFn(sink);
    if (!fn) return null;
    const names = new Set<string>();
    for (const node of path) if (node.kind() === "identifier" && enclosingFn(node)?.equals(fn)) names.add(node.text());
    if (names.size === 0) return null;
    const at = sink.range().start.index;
    for (const branch of fn.findAll({ rule: { kind: "if_statement" } })) {
      const condition = branch.field("condition");
      if (!condition || condition.range().start.index > at) continue;
      const mentions = condition.findAll({ rule: { kind: "identifier" } }).some((id) => names.has(id.text()));
      if (!mentions) continue;
      const tests = condition.find({ rule: { any: [{ kind: "call_expression" }, { kind: "regex" }] } }) !== null || /[=!]==?\s*["'`]|["'`]\s*[=!]==?/.test(condition.text());
      if (!tests) continue;
      const consequence = branch.field("consequence");
      const exits = consequence?.find({ rule: { any: [{ kind: "return_statement" }, { kind: "throw_statement" }] } }) !== null;
      const encloses = sink.ancestors().some((ancestor) => ancestor.equals(branch));
      if (exits || encloses) return condition;
    }
    return null;
  };

  /** The literal text a URL expression starts with, following one `const`. */
  const leadingLiteral = (node: SgNode | null, ctx: ApiContext): string | null => {
    const value = unwrap(node);
    if (!value) return null;
    if (value.kind() === "template_string") return value.text().slice(1).split("${")[0] ?? null;
    if (value.kind() === "binary_expression") return leadingLiteral(value.field("left"), ctx);
    if (value.kind() === "string") return strVal(value);
    if (value.kind() === "identifier") {
      const constant = constValue(value, ctx.lookups.definition);
      if (constant && !constant.equals(value)) return leadingLiteral(constant, ctx);
      const def = ctx.lookups.definition.get(value)?.[0]?.node;
      const decl = def ? [def, ...def.ancestors()].find((a) => a.kind() === "variable_declarator") : null;
      const init = decl?.field("value");
      return init && !init.equals(value) && init.kind() !== "identifier" ? leadingLiteral(init, ctx) : null;
    }
    return null;
  };

  async function flowOfArg(sink: SinkHit, arg: SgNode, options: FlowOptions): Promise<Flow | null> {
    if (literalOnly(arg)) return null;
    const { ctx, frameworks } = options;
    const at = loc(sink.call);
    const inside = (sink as HelperSinkHit).inside;
    const base = { ...at, rule: RULES[sink.kind], sink: { api: sink.api, kind: sink.kind, variant: sink.variant ?? null, library: sink.library, ...(inside ? { inside } : {}) } };
    const sinkEvidence: Evidence = { ...at, role: "sink", note: `${sink.api}: ${sink.kind} sink${sink.variant ? ` (${sink.variant})` : ""}`, by: "symbols" };
    const flowLookups = [ctx.lookups.flow.sources, ctx.lookups.flow.returns];
    /** The backward crawl, continued through class fields: a read of `this.x` goes on from every value the class gives `x`. */
    const crawlFrom = async (stopAt?: SgNode[]): Promise<Reached> => {
      const starts: SgNode[] = [arg];
      const seen = new Set<string>([arg.key()]);
      const limits = { maxDepth: options.maxDepth ?? 40, maxSteps: 30_000, ...(stopAt ? { stopAt } : {}) };
      let map: Reached = await crawl<FlowMeta>(flowLookups, starts, limits);
      for (let round = 0; round < 3; round++) {
        const more: SgNode[] = [];
        for (const [node] of map) {
          if (node.kind() !== "member_expression" || unwrap(node.field("object"))?.kind() !== "this") continue;
          for (const value of facts.syntax.fieldValues(node).values) {
            if (seen.has(value.key())) continue;
            seen.add(value.key());
            more.push(value);
          }
        }
        if (!more.length) break;
        starts.push(...more);
        map = await crawl<FlowMeta>(flowLookups, starts, limits);
      }
      return map;
    };
    let reached: Reached;
    try {
      reached = await crawlFrom();
    } catch {
      return { ...base, verdict: "unknown", source: null, through: [], why: "the backward crawl from the sink hit its limit", evidence: [sinkEvidence] };
    }

    type Found = { hit: SourceHit; kind: SourceKind; at: SgNode; label: string; path: SgNode[]; owner?: FieldVerdict };
    /** Reads of fields the server decides: not input, kept to say why a sink is cleared. */
    const serverFields: Found[] = [];
    const sourcesIn = (map: Reached) => {
      const found: Found[] = [];
      for (const [node] of map) {
        const hit = sourcesOf(node, frameworks).get(node.key());
        if (!hit) continue;
        const path = pathOf(map, node);
        if (hit.members) {
          const read = memberRead(path, hit.members, options.fields);
          if (!read) continue;
          const one: Found = { hit, kind: read.kind, at: read.node, label: `${hit.label}: ${read.name}`, path, ...(read.owner ? { owner: read.owner } : {}) };
          if (read.owner === "server" || read.owner === "absent") serverFields.push(one);
          else found.push(one);
        } else found.push({ hit, kind: hit.kind, at: node, label: hit.label, path });
      }
      const rank = (one: Found) => (one.owner === undefined || one.owner === "client" ? 0 : one.owner === "checked" ? 1 : 2);
      return found.sort((a, b) => rank(a) - rank(b));
    };

    let found = sourcesIn(reached);
    if (found.length === 0 && serverFields.length) {
      const read = serverFields[0]!;
      return { ...base, verdict: "sanitized", basis: "server-field", source: { ...loc(read.at), kind: read.kind, label: read.label }, through: [], why: `the value is a request field that every configuration of the library putting it there, in this repository, sets on the server side`, evidence: [{ ...loc(read.at), role: "value", note: `${read.label}: set by the server`, by: "dataflow" }, sinkEvidence] };
    }
    if (found.length === 0) {
      const fromKeys = new Set<string>();
      for (const [, edge] of reached) if (edge) fromKeys.add(edge.from.key());
      if (sink.kind === "url" && FIXED_HOST.test(leadingLiteral(arg, ctx) ?? "")) return null;
      for (const [node, edge] of reached) {
        if (edge && edge.kind === "parameter" && edge.boundary && !fromKeys.has(node.key()) && !sourcesOf(node, frameworks).has(node.key())) {
          return { ...base, verdict: "unknown", source: null, through: [], why: `the value comes from the parameter \`${ident(edge.name) ?? "?"}\`, which nothing in the repository passes a value to`, evidence: [{ ...loc(node), role: "value", note: "a parameter with no caller in reach", by: "dataflow" }, sinkEvidence] };
        }
      }
      return null;
    }

    const sanitizers: SgNode[] = [];
    const pathChecks: {
      /** Allow-list replaces that keep `.`: no separator survives, but the value can still be `..`. */
      partial: SgNode | null;
      /** Functions on the path that clean on some paths only, or only test. */
      somePaths: { node: SgNode; result: Cleaning } | null;
      testsOnly: { node: SgNode; result: Cleaning } | null;
    } = { partial: null, somePaths: null, testsOnly: null };
    const classify = async (path: SgNode[], map: Reached, skip: SgNode) => {
      const through: string[] = [];
      const hops: Evidence[] = [];
      for (let index = 0; index < path.length; index++) {
        const node = path[index]!;
        const edge = map.get(node);
        const call = unwrap(node);
        if (node.equals(skip)) continue;
        if (edge?.crossing) hops.push({ ...loc(node), role: "hop", note: edge.crossing === "into" ? "returned by a function of the repository" : `passed as an argument to \`${ident(edge.name) ?? "a function"}\``, by: "dataflow" });
        if (!call || (call.kind() !== "call_expression" && call.kind() !== "new_expression")) continue;
        const kept = allowListReplace(call, sink.kind);
        if (kept === "safe" || (kept === "name" && joinedToText(path.slice(index + 1)))) {
          sanitizers.push(node);
          hops.push({ ...loc(node), role: "hop", note: kept === "safe" ? "a replace that keeps only an allow-list of characters with no separator and no `.`: a sanitizer for path" : "a replace that keeps only an allow-list of characters with no separator, joined to literal text: it cannot be a whole `..` segment", by: "syntax" });
          continue;
        }
        if (kept === "name") {
          pathChecks.partial ??= node;
          hops.push({ ...loc(node), role: "check", note: "a replace that keeps only an allow-list of characters with no separator, but `.` stays: the whole value can still be `..`", by: "syntax" });
          continue;
        }
        const ref = await facts.apiOfCall(call, ctx);
        if (ref?.library.sanitizers?.some((fact) => facts.apiMatches(fact.api, ref.api) && fact.for.includes(sink.kind))) {
          sanitizers.push(node);
          hops.push({ ...loc(node), role: "hop", note: `${ref.library.library.name}.${ref.api}: a sanitizer for ${sink.kind}`, by: "symbols" });
          continue;
        }
        if (ref?.library.propagators?.some((fact) => fact.api !== undefined && facts.apiMatches(fact.api, ref.api))) continue;
        const fn = unwrap(call.kind() === "new_expression" ? call.field("constructor") : call.field("function"));
        const method = fn?.kind() === "member_expression" ? fn.field("property")?.text() ?? "" : "";
        if (method && ctx.index.libraries.some((library) => library.propagators?.some((fact) => fact.method === method))) continue;
        if (ctx.lookups.flow.returns.get(call)?.length || ctx.lookups.flow.returns.get(node)?.length) {
          const summaries = flowSummaries(ctx);
          const callee = summaries.calleeOf(call);
          const prev = path[index - 1];
          const position = callee && prev ? summaries.argOf(call, prev) : null;
          const result = callee && position !== null && position >= 0 ? await cleaning(callee, position, sink.kind, ctx, new Set()) : NONE;
          if (result.level === "all") {
            sanitizers.push(node);
            hops.push({ ...loc(node), role: "hop", note: `through \`${callName(call)}\`, a function of the repository that cleans the value for ${sink.kind} on every path (its flow summary)`, by: "dataflow" }, ...result.evidence);
            continue;
          }
          if (result.level === "some") {
            pathChecks.somePaths ??= { node, result };
            hops.push({ ...loc(node), role: "hop", note: `through \`${callName(call)}\`, which cleans the value on some paths only (its flow summary)`, by: "dataflow" }, ...result.evidence);
            continue;
          }
          if (result.level === "tests") {
            pathChecks.testsOnly ??= { node, result };
            hops.push({ ...loc(node), role: "hop", note: `through \`${callName(call)}\`, which only tests the value (its flow summary)`, by: "dataflow" }, ...result.evidence);
            continue;
          }
          hops.push({ ...loc(node), role: "hop", note: `through \`${callName(call)}\`, a function of the repository`, by: "dataflow" });
          continue;
        }
        if (ref) {
          through.push(`${ref.library.library.name}.${ref.api}`);
          continue;
        }
        through.push(callName(call));
      }
      return { through: [...new Set(through)], hops };
    };

    let chosen = found[0]!;
    let detail = await classify(chosen.path, reached, chosen.at);
    if (sanitizers.length) {
      let avoiding: Reached | null = null;
      try {
        avoiding = await crawlFrom(sanitizers);
      } catch {
        avoiding = null;
      }
      const stopKeys = new Set(sanitizers.map((node) => node.key()));
      const still = avoiding ? sourcesIn(avoiding).filter((candidate) => !candidate.path.some((node) => stopKeys.has(node.key()))) : [];
      if (still.length === 0) {
        const source = { ...loc(chosen.at), kind: chosen.kind, label: chosen.label };
        return { ...base, verdict: "sanitized", source, through: [], why: `a sanitizer for ${sink.kind} is on every path from the input`, evidence: [{ ...loc(chosen.at), role: "source", note: chosen.label, by: "dataflow" }, ...detail.hops, sinkEvidence] };
      }
      chosen = still[0]!;
      found = still;
      sanitizers.length = 0;
      pathChecks.partial = null;
      pathChecks.somePaths = null;
      pathChecks.testsOnly = null;
      detail = await classify(chosen.path, avoiding!, chosen.at);
    }

    const source = { ...loc(chosen.at), kind: chosen.kind, label: chosen.label };
    const evidence: Evidence[] = [{ ...loc(chosen.at), role: "source", note: chosen.label, by: "dataflow" }, ...detail.hops.slice(0, 12), sinkEvidence];
    if (sink.kind === "url") {
      const prefix = leadingLiteral(arg, ctx);
      if (prefix !== null && FIXED_HOST.test(prefix)) {
        return { ...base, verdict: "sanitized", source, through: detail.through, why: "the URL starts with a literal scheme and host: the input can change the path or query, not where the request goes", evidence };
      }
    }
    const check = checkBefore(sink.call, chosen.path);
    if (check) {
      for (const call of check.findAll({ rule: { kind: "call_expression" } })) {
        const ref = await facts.apiOfCall(call, ctx);
        if (!ref?.library.checks?.some((fact) => facts.apiMatches(fact.api, ref.api) && fact.for.includes(sink.kind))) continue;
        evidence.splice(evidence.length - 1, 0, { ...loc(call), role: "check", note: `${ref.library.library.name}.${ref.api}: a check for ${sink.kind} guards the sink`, by: "symbols" });
        return { ...base, verdict: "sanitized", source, through: detail.through, why: `a library check for ${sink.kind} on the value guards the sink`, evidence };
      }
      evidence.splice(evidence.length - 1, 0, { ...loc(check), role: "check", note: "a condition on the value runs before the sink; whether it is sufficient is not decided", by: "syntax" });
      return { ...base, verdict: "needs_review", basis: "check", source, through: detail.through, why: "untrusted input reaches the sink, and a check on the value runs first", evidence };
    }
    if (detail.through.length) {
      return { ...base, verdict: "needs_review", basis: "opaque", source, through: detail.through, why: `untrusted input reaches the sink through ${detail.through.map((name) => `\`${name}\``).join(", ")}, which the analysis cannot see into`, evidence };
    }
    if (pathChecks.somePaths) {
      return { ...base, verdict: "needs_review", basis: "some-paths", source, through: [], why: `untrusted input reaches the sink through \`${callName(unwrap(pathChecks.somePaths.node)!)}\`, which cleans it for ${sink.kind} on some paths only`, evidence };
    }
    if (pathChecks.testsOnly) {
      return { ...base, verdict: "needs_review", basis: "check", source, through: [], why: `untrusted input reaches the sink through \`${callName(unwrap(pathChecks.testsOnly.node)!)}\`, which tests the value and can stop early but does not clean it: a check runs, whether it is enough is not decided`, evidence };
    }
    if (pathChecks.partial) {
      return { ...base, verdict: "needs_review", basis: "allow-list", source, through: [], why: "untrusted input reaches the path sink through a replace that removes every separator but keeps `.`: the value cannot hold a directory, but it can still be `..`", evidence };
    }
    if (chosen.owner === "checked") {
      return { ...base, verdict: "needs_review", basis: "field", source, through: [], why: `the value is a request field (${chosen.label}) that a configuration in this repository builds through a function with a check on the sender's values; whether the check is enough is not decided`, evidence };
    }
    if (chosen.owner === "client-name" && sink.kind === "path") {
      return { ...base, verdict: "needs_review", basis: "name", source, through: [], why: `the sender picks the file name in this value (${chosen.label}); the library has removed directories and \`.\`/\`..\` from it, so the path stays in its folder, but it can name any file there`, evidence };
    }
    return { ...base, verdict: "tainted", source, through: [], why: `untrusted input (${chosen.kind}) reaches the ${sink.kind} sink with no sanitizer on the path`, evidence };
  }

  const RANK: Record<FlowVerdict, number> = { tainted: 0, needs_review: 1, unknown: 2, sanitized: 3 };

  /** The function an option holds: written inline, or a name bound to one. */
  const functionAt = (node: SgNode | null, ctx: ApiContext): SgNode | null => {
    const value = unwrap(node);
    if (!value) return null;
    if (FN_LIKE.has(value.kind())) return value;
    if (value.kind() !== "identifier" && value.kind() !== "shorthand_property_identifier") return null;
    const def = ctx.lookups.definition.get(value)?.[0]?.node;
    const decl = def ? [def, ...def.ancestors()].find((a) => a.kind() === "variable_declarator" || a.kind() === "function_declaration") : null;
    if (decl?.kind() === "function_declaration") return decl;
    const init = unwrap(decl?.field("value"));
    return init && FN_LIKE.has(init.kind()) ? init : null;
  };

  /** What a name (`{ storage }`) is initialised with, or the name itself when it is not a declared variable. */
  const declaredValue = (name: SgNode, ctx: ApiContext): SgNode => {
    const def = ctx.lookups.definition.get(name)?.[0]?.node;
    const decl = def ? [def, ...def.ancestors()].find((a) => a.kind() === "variable_declarator") : null;
    return unwrap(decl?.field("value")) ?? name;
  };

  /** A parameter's name node: the identifier itself, or the pattern of a typed parameter. */
  const paramName = (param: SgNode | undefined): SgNode | null => {
    if (!param) return null;
    if (param.kind() === "identifier") return param;
    const pattern = param.field("pattern");
    return pattern?.kind() === "identifier" ? pattern : null;
  };

  /**
   * Who decides a field that functions of a configuration build: the worst over the functions. Each one's
   * file parameter is input with the table's own fields, its other parameters (the request) are input as a
   * whole, and what it hands back is read as a path sink. A value that reaches no input (a flow that is
   * `unknown`: it ends at a parameter nothing in reach passes) is the server's.
   */
  const fromCallbacks = async (callbacks: readonly FieldCallback[], maker: SgNode | null, library: LibrarySecurity, table: Record<string, FieldVerdict>, ctx: ApiContext): Promise<FieldVerdict> => {
    let worst: FieldVerdict = "absent";
    for (const callback of callbacks) {
      const fn = maker ? functionAt(facts.argNode(maker, callback.fn, ctx.lookups.definition), ctx) : null;
      if (!fn) {
        worst = worseField(worst, callback.otherwise);
        continue;
      }
      const params = fn.field("parameter") ? [fn.field("parameter")!] : named(fn.field("parameters"));
      const file = paramName(params[callback.file]);
      const done = paramName(params[callback.done]);
      const results = done ? fn.findAll({ rule: { kind: "call_expression" } }).filter((call) => unwrap(call.field("function"))?.text() === done.text()) : [];
      const sinks: SinkHit[] = [];
      for (const call of results) {
        const value = unwrap(facts.syntax.args(call)[callback.result]);
        if (value) sinks.push({ call, kind: "path", args: [value], api: `${library.library.name} ${typeof callback.fn === "object" && "option" in callback.fn ? String(callback.fn.option) : "callback"}`, library: library.library.name });
      }
      if (!file || sinks.length === 0) {
        worst = worseField(worst, "client");
        continue;
      }
      const members: Record<string, SourceKind> = Object.fromEntries(Object.keys(table).map((name) => [name, "file" as SourceKind]));
      const owners: Record<string, FieldVerdict> = { ...table };
      const hits: SourceHit[] = [{ node: file, kind: "file", label: `the file ${library.library.name} passes to this function`, members }];
      params.forEach((param, index) => {
        const name = paramName(param);
        if (name && index !== callback.file && index !== callback.done) hits.push({ node: name, kind: "request", label: `parameter ${index} of this function, which ${library.library.name} calls with the request` });
      });
      const at = file.getRoot().filename();
      const framework: FrameworkSecurity = {
        framework: library.library,
        sources: (root) => (root.getRoot().filename() === at ? hits : []),
        entryPoints: () => [],
        sinks: () => [],
        guardShape: () => ({ reads: [], rejects: [] }),
      };
      const flows = await taint().flows(sinks, { ctx, frameworks: [framework], fields: owners });
      if (flows.length < sinks.length) worst = worseField(worst, "server");
      for (const flow of flows) {
        const verdict: FieldVerdict = flow.verdict === "sanitized" || flow.verdict === "unknown" ? "server" : flow.verdict === "tainted" ? "client" : flow.basis === "name" ? "client-name" : "checked";
        worst = worseField(worst, verdict);
      }
    }
    return worst;
  };

  return {
    /**
     * The configurations in a file of libraries that put fields on the request (`requestFields` facts), and
     * who decides each field under each configuration. An options argument that is not an object in reach
     * makes every field the sender's. Merge the result over the repository with `worseField` and pass it to
     * `flows()` as `fields`.
     */
    async requestFields(root: SgNode, ctx: ApiContext): Promise<FieldConfig[]> {
      const out: FieldConfig[] = [];
      const tables = ctx.index.libraries.flatMap((library) => (library.requestFields ?? []).map((fact) => ({ library, fact })));
      if (tables.length === 0) return out;
      for (const call of root.findAll({ rule: { any: [{ kind: "call_expression" }, { kind: "new_expression" }] } })) {
        const ref = await facts.apiOfCall(call, ctx);
        if (!ref) continue;
        for (const { library, fact } of tables) {
          if (ref.library !== library || !facts.apiMatches(fact.api, ref.api)) continue;
          const table: Record<string, FieldVerdict> = { ...fact.fields };
          const positions = new Set((fact.options ?? []).map((rule) => (typeof rule.arg === "number" ? null : "chain" in rule.arg ? null : rule.arg.arg)).filter((position): position is number => position !== null));
          const opaque = [...positions].some((position) => {
            const given = facts.syntax.args(call)[position];
            return given !== undefined && constValue(given, ctx.lookups.definition)?.kind() !== "object";
          });
          let note: string | undefined;
          if (opaque) {
            for (const rule of fact.options ?? []) for (const field of Object.keys(rule.fields)) table[field] = "client";
            note = "the options are not an object in reach: every field they could set is read as the sender's";
          } else {
            for (const rule of fact.options ?? []) {
              const value = facts.argNode(call, rule.arg, ctx.lookups.definition);
              if (!value) continue;
              if (rule.equals !== undefined) {
                const constant = constValue(value, ctx.lookups.definition);
                if (!constant || (typeof rule.equals === "boolean" ? constant.text() !== String(rule.equals) : strVal(constant) !== rule.equals)) continue;
              }
              let maker: SgNode | null = null;
              if (rule.is) {
                const made = await facts.valueApi(value.kind() === "shorthand_property_identifier" ? declaredValue(value, ctx) : value, ctx);
                if (!made || made.library !== library || !facts.apiMatches(rule.is, made.api)) continue;
                maker = made.origin ?? null;
              }
              for (const [field, owner] of Object.entries(rule.fields)) table[field] = Array.isArray(owner) ? await fromCallbacks(owner, maker, library, { ...table }, ctx) : owner;
            }
          }
          const owners: Record<string, FieldVerdict> = {};
          for (const under of fact.under) for (const [field, owner] of Object.entries(table)) owners[`${under}.${field}`] = owner;
          out.push({ ...loc(call), library: library.library.name, api: ref.api, owners, ...(note ? { note } : {}) });
        }
      }
      return out;
    },
    worseField,
    /**
     * Sinks inside the repository's own functions, seen from their callers: a call in this file to a function
     * whose flow summary says a parameter reaches a library sink's dangerous argument (directly, or through
     * up to three more of the repository's functions) is a sink at that argument, reported at the call.
     * Each hit carries `inside`, the library sink's place: read the flows with `helperFallbacks()`, which keeps
     * one only where the library sink inside got no verdict of its own.
     */
    async helperSinks(root: SgNode, ctx: ApiContext): Promise<HelperSinkHit[]> {
      const summaries = flowSummaries(ctx);
      const contains = (outer: SgNode, inner: SgNode) => outer.range().start.index <= inner.range().start.index && inner.range().end.index <= outer.range().end.index;
      type Inside = { kind: SinkKind; api: string; variant?: SinkHit["variant"]; library: string; via: string[]; at: Loc };
      const memo = new Map<string, Inside[]>();
      const inside = async (fn: SgNode, param: number, visiting: Set<string>): Promise<Inside[]> => {
        const key = `${fn.key()}#${param}`;
        if (memo.has(key)) return memo.get(key)!;
        if (visiting.has(key) || visiting.size > 3) return [];
        visiting.add(key);
        const summary = await summaries.of(fn);
        const p = summary.params.find((candidate) => candidate.index === param);
        const found: Inside[] = [];
        for (const { call, arg } of p?.inner ?? []) {
          const value = facts.syntax.args(call)[arg];
          if (!value) continue;
          /** Whether the parameter is cleaned for `kind` on every path to `target`, inside this function. */
          const cleanedBefore = async (target: SgNode, kind: SinkKind) => {
            const between = await summaries.toward(fn, param, target);
            if (!between.reached) return true;
            return (await judge(fn, summary.name, p!.name, between.every, between.some, [], true, kind, ctx, new Set())).level === "all";
          };
          const ref = await facts.apiOfCall(call, ctx);
          if (ref) {
            for (const hit of facts.sinkHits([{ ...ref, node: call }], ctx, root)) {
              const selected = hit.args.find((candidate) => contains(value, candidate) || contains(candidate, value));
              if (!selected) continue;
              if (hit.kind === "url" && FIXED_HOST.test(leadingLiteral(selected, ctx) ?? "")) continue;
              if (await cleanedBefore(selected, hit.kind)) continue;
              found.push({ kind: hit.kind, api: hit.api, variant: hit.variant, library: hit.library, via: [summary.name], at: loc(call) });
            }
            continue;
          }
          const callee = summaries.calleeOf(call);
          if (callee) {
            for (const deeper of await inside(callee, arg, visiting)) {
              if (await cleanedBefore(value, deeper.kind)) continue;
              found.push({ ...deeper, via: [summary.name, ...deeper.via] });
            }
          }
        }
        visiting.delete(key);
        memo.set(key, found);
        return found;
      };
      const out: HelperSinkHit[] = [];
      for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
        const callee = summaries.calleeOf(call);
        if (!callee) continue;
        const summary = await summaries.of(callee);
        for (const p of summary.params) {
          const value = facts.syntax.args(call)[p.index];
          if (!value) continue;
          const seen = new Set<string>();
          for (const hit of await inside(callee, p.index, new Set())) {
            const id = `${hit.kind}:${hit.api}`;
            if (seen.has(id)) continue;
            seen.add(id);
            out.push({ call, kind: hit.kind, args: [value], api: `${hit.api} (inside ${hit.via.map((name) => `\`${name}\``).join(" → ")})`, ...(hit.variant ? { variant: hit.variant } : {}), library: hit.library, inside: hit.at });
          }
        }
      }
      return out;
    },
    /**
     * Helper-sink flows as a fallback. The backward crawl from a sink inside a helper usually goes on to the
     * helper's callers, and then the sink's own record already holds the flow (or its sanitizer, or its check);
     * a second record at each call would report the same flow again, once per layer. So a helper-sink flow is
     * kept only when it is `tainted` or `needs_review` and the library sink inside has no `tainted`,
     * `needs_review` or `sanitized` record of the same rule among `flows` (over the whole repository): that
     * is, when the crawl from inside could not reach a caller that passes input.
     */
    helperFallbacks(helperFlows: readonly Flow[], flows: readonly Flow[]): Flow[] {
      const decided = new Set(flows.filter((flow) => !flow.sink.inside && flow.verdict !== "unknown").map((flow) => `${flow.file}:${flow.line}:${flow.rule}`));
      return helperFlows.filter((flow) => (flow.verdict === "tainted" || flow.verdict === "needs_review") && flow.sink.inside && !decided.has(`${flow.sink.inside.file}:${flow.sink.inside.line}:${flow.rule}`));
    },
    /** For each sink call: the worst verdict over its dangerous arguments, or nothing when they are built from literals or values no source reaches. */
    async flows(sinks: readonly SinkHit[], options: FlowOptions): Promise<Flow[]> {
      const out: Flow[] = [];
      const seen = new Set<string>();
      for (const sink of sinks) {
        let worst: Flow | null = null;
        const targets = [...sink.args];
        if (sink.kind === "command" && sink.variant === "argv" && SHELLS.test(strVal(sink.args[0]) ?? "")) {
          const list = unwrap(facts.syntax.args(sink.call)[1]);
          const items = list?.kind() === "array" ? named(list) : [];
          const flag = items.findIndex((item) => SHELL_FLAGS.test(strVal(item) ?? ""));
          if (flag >= 0 && items[flag + 1]) targets.push(items[flag + 1]!);
        }
        for (const arg of targets) {
          const flow = await flowOfArg(sink, arg, options);
          if (flow && (!worst || RANK[flow.verdict] < RANK[worst.verdict])) worst = flow;
        }
        if (!worst) continue;
        const key = `${worst.file}:${worst.line}:${worst.rule}`;
        if (seen.has(key)) {
          const index = out.findIndex((flow) => `${flow.file}:${flow.line}:${flow.rule}` === key);
          if (index >= 0 && RANK[worst.verdict] < RANK[out[index]!.verdict]) out[index] = worst;
          continue;
        }
        seen.add(key);
        out.push(worst);
      }
      return out;
    },
    rules: RULES,
  };
}

export default taint;
