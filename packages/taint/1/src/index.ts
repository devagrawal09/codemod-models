import type { SgNode } from "codemod/ast-grep";
import { crawl } from "codemod/semantic";
import { type ApiContext, type Evidence, type FrameworkSecurity, type Loc, type SinkHit, type SinkKind, type SourceHit, type SourceKind, securityFacts } from "@codemod-models/security-facts-1";

/** What the analysis decided about one sink argument. */
export type FlowVerdict = "tainted" | "sanitized" | "needs_review" | "unknown";

/** One sink argument and what reaches it. JSON, so a `forEachFile` callback can return it. */
export interface Flow extends Loc {
  rule: string;
  verdict: FlowVerdict;
  sink: { api: string; kind: SinkKind; variant: string | null; library: string };
  /** Where the untrusted value is first read, when one reaches the sink. */
  source: (Loc & { kind: SourceKind; label: string }) | null;
  /** Calls the value passes through that the analysis cannot see into, by name. */
  through: string[];
  why: string;
  evidence: Evidence[];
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

/** What `flows()` reads a file against. */
export interface FlowOptions {
  ctx: ApiContext;
  frameworks: readonly FrameworkSecurity[];
  /** How many edges back from a sink the crawl goes. Default 40. */
  maxDepth?: number;
}

type Reached = Awaited<ReturnType<typeof crawl>>;

const FIXED_HOST = /^https?:\/\/[^/?#$\s]+[/?#]/;
/** Programs that read their next argument as a command line: an argv call that starts one is a shell call. */
const SHELLS = /^(.*\/)?(sh|bash|zsh|dash|ksh|ash|cmd|cmd\.exe|powershell|powershell\.exe|pwsh)$/;
const SHELL_FLAGS = /^(-c|-lc|-ic|\/c|\/C|-Command|-command)$/;
const LITERAL_KINDS = new Set(["string", "number", "true", "false", "null", "undefined", "regex"]);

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

  /** Which untrusted member of a container the path reads first, or null when it reads another one. */
  const memberRead = (path: SgNode[], members: Record<string, SourceKind>): { kind: SourceKind; node: SgNode; name: string } | null => {
    let dotted = "";
    let hops = 0;
    for (const node of path.slice(1)) {
      let name: string | null = null;
      if (node.kind() === "member_expression") name = node.field("property")?.text() ?? null;
      else if (node.kind() === "subscript_expression") name = strVal(node.field("index"));
      else if (node.kind() === "shorthand_property_identifier_pattern") name = node.text();
      else if (node.kind() === "pair_pattern") name = node.field("key")?.text() ?? null;
      else if (node.kind() === "call_expression") {
        const callee = unwrap(node.field("function"));
        name = callee?.kind() === "member_expression" ? callee.field("property")?.text() ?? null : null;
        if (name === null) return null;
      }
      if (name === null) continue;
      dotted = dotted ? `${dotted}.${name}` : name;
      hops += 1;
      const kind = members[dotted];
      if (kind) return { kind, node, name: dotted };
      if (!Object.keys(members).some((key) => key.startsWith(`${dotted}.`))) return null;
      if (hops >= 3) return null;
    }
    return null;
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
    const base = { ...at, rule: RULES[sink.kind], sink: { api: sink.api, kind: sink.kind, variant: sink.variant ?? null, library: sink.library } };
    const sinkEvidence: Evidence = { ...at, role: "sink", note: `${sink.api}: ${sink.kind} sink${sink.variant ? ` (${sink.variant})` : ""}`, by: "symbols" };
    const flowLookups = [ctx.lookups.flow.sources, ctx.lookups.flow.returns];
    /** The backward crawl, continued through class fields: a read of `this.x` goes on from every value the class gives `x`. */
    const crawlFrom = async (stopAt?: SgNode[]): Promise<Reached> => {
      const starts: SgNode[] = [arg];
      const seen = new Set<string>([arg.key()]);
      const limits = { maxDepth: options.maxDepth ?? 40, maxSteps: 30_000, ...(stopAt ? { stopAt } : {}) };
      let map: Reached = await crawl(flowLookups, starts, limits);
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
        map = await crawl(flowLookups, starts, limits);
      }
      return map;
    };
    let reached: Reached;
    try {
      reached = await crawlFrom();
    } catch {
      return { ...base, verdict: "unknown", source: null, through: [], why: "the backward crawl from the sink hit its limit", evidence: [sinkEvidence] };
    }

    const sourcesIn = (map: Reached) => {
      const found: { hit: SourceHit; kind: SourceKind; at: SgNode; label: string; path: SgNode[] }[] = [];
      for (const [node] of map) {
        const hit = sourcesOf(node, frameworks).get(node.key());
        if (!hit) continue;
        const path = pathOf(map, node);
        if (hit.members) {
          const read = memberRead(path, hit.members);
          if (read) found.push({ hit, kind: read.kind, at: read.node, label: `${hit.label}: ${read.name}`, path });
        } else found.push({ hit, kind: hit.kind, at: node, label: hit.label, path });
      }
      return found;
    };

    let found = sourcesIn(reached);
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
    const classify = async (path: SgNode[], map: Reached, skip: SgNode) => {
      const through: string[] = [];
      const hops: Evidence[] = [];
      for (const node of path) {
        const edge = map.get(node);
        const call = unwrap(node);
        if (node.equals(skip)) continue;
        if (edge?.crossing) hops.push({ ...loc(node), role: "hop", note: edge.crossing === "into" ? "returned by a function of the repository" : `passed as an argument to \`${ident(edge.name) ?? "a function"}\``, by: "dataflow" });
        if (!call || (call.kind() !== "call_expression" && call.kind() !== "new_expression")) continue;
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
      return { ...base, verdict: "needs_review", source, through: detail.through, why: "untrusted input reaches the sink, and a check on the value runs first", evidence };
    }
    if (detail.through.length) {
      return { ...base, verdict: "needs_review", source, through: detail.through, why: `untrusted input reaches the sink through ${detail.through.map((name) => `\`${name}\``).join(", ")}, which the analysis cannot see into`, evidence };
    }
    return { ...base, verdict: "tainted", source, through: [], why: `untrusted input (${chosen.kind}) reaches the ${sink.kind} sink with no sanitizer on the path`, evidence };
  }

  const RANK: Record<FlowVerdict, number> = { tainted: 0, needs_review: 1, unknown: 2, sanitized: 3 };

  return {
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
