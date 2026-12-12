// Assertions in Chai 4's three styles, with `expect` and `should` chains
// parsed into parts, and `chai.use(plugin)` calls.

import type { SgNode } from "codemod/ast-grep";
import { callArgs, unwrap } from "./ast.ts";

/** Words that only read well: `to`, `be`, `have`... */
export const LANGUAGE_CHAINS = new Set(["to", "be", "been", "is", "that", "which", "and", "has", "have", "with", "at", "of", "same", "but", "does", "still", "also"]);
/** Words that set a flag the next assertion reads. */
export const FLAGS = new Set(["not", "deep", "nested", "own", "ordered", "any", "all", "itself"]);
/** Assertions by property access: `.true`, `.exist`. */
export const PROPERTY_ASSERTIONS = new Set(["ok", "true", "false", "null", "undefined", "NaN", "exist", "empty", "arguments", "Arguments", "extensible", "sealed", "frozen", "finite"]);
/** Assertions by call: `.equal(x)`. */
export const METHOD_ASSERTIONS = new Set([
  "equal", "equals", "eq", "eql", "eqls", "above", "gt", "greaterThan", "least", "gte", "greaterThanOrEqual", "below", "lt", "lessThan",
  "most", "lte", "lessThanOrEqual", "within", "instanceof", "instanceOf", "property", "ownProperty", "haveOwnProperty", "ownPropertyDescriptor",
  "haveOwnPropertyDescriptor", "match", "matches", "string", "keys", "key", "throw", "throws", "Throw", "respondTo", "respondsTo", "satisfy",
  "satisfies", "closeTo", "approximately", "members", "oneOf", "change", "changes", "increase", "increases", "decrease", "decreases", "by", "fail",
]);
/** Called, an assertion; read as a property, a flag for what follows (`.include.members`, `.length.above`). */
export const CHAINABLE = new Set(["a", "an", "include", "includes", "contain", "contains", "length", "lengthOf"]);

export type PartKind = "chain" | "flag" | "assertion" | "unknown";

/** One link of an `expect`/`should` chain. */
export interface ChainPart {
  name: string;
  /** The property identifier. */
  node: SgNode;
  /** The member expression ending in it. */
  member: SgNode;
  /** The call when the part is called: `.equal(1)`. */
  call: SgNode | null;
  args: SgNode[];
  /** `chain` (to, be), `flag` (not, deep, and an uncalled chainable like `.include`), `assertion`, or `unknown` (a plugin's, or a typo). */
  kind: PartKind;
}

export type Style = "expect" | "should" | "assert";

export interface Assertion {
  style: Style;
  /** The whole expression: the outermost link of the chain, or the assert call. */
  node: SgNode;
  /** `expect(x)`, the object `.should` is read on, or the `assert...(...)` call. */
  base: SgNode;
  /** The `expect`/`assert`/`should`/module identifier the assertion starts from; null for `x.should...`. */
  baseName: SgNode | null;
  /** The value under test: `expect(x)`'s `x`, `x` in `x.should`, an assert call's first argument. */
  subject: SgNode | null;
  /** `expect(x, "message")`'s message; `assert(x, "message")`'s. */
  message: SgNode | null;
  /** The chain after the base (`expect` and `should`), in order. */
  parts: ChainPart[];
  /** The flags set along the chain, in order. */
  flags: string[];
  negated: boolean;
  /** The parts that assert. More than one means a chained assertion (`.a("string").and.have.lengthOf(2)`). */
  assertions: ChainPart[];
  /** Parts Chai 4 doesn't know: a plugin's (`.eventually`, `.calledWith`). */
  unknown: ChainPart[];
  /** assert style: the method (`equal`, `deepEqual`), null for `assert(x)`; `should.exist(x)` and friends too. */
  method: string | null;
  /** assert style: the call's arguments. */
  args: SgNode[];
  /** The expression is a statement of its own. */
  statement: boolean;
  /** Comments inside the expression. */
  comments: boolean;
}

export interface Plugin {
  /** The `chai.use(...)` call. */
  node: SgNode;
  pluginNode: SgNode | null;
  /** The plugin as written. */
  name: string;
  /** The module the plugin comes from, when the model can tell (`chai-as-promised`). */
  module: string | null;
}

export interface Resolver {
  /** The Chai export (or `chai`) an identifier refers to. */
  exportOf(id: SgNode): string | null;
  /** `x.should` chains count (should() was called, or chai/register-should imported). */
  shouldEnabled: boolean;
}

function kindOf(name: string, called: boolean): PartKind {
  if (LANGUAGE_CHAINS.has(name)) return "chain";
  if (FLAGS.has(name)) return "flag";
  if (CHAINABLE.has(name)) return called ? "assertion" : "flag";
  if (PROPERTY_ASSERTIONS.has(name) || METHOD_ASSERTIONS.has(name)) return "assertion";
  return "unknown";
}

function same(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  return !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

/** The chain from `start` outwards, and the outermost node. */
export function chainFrom(start: SgNode): { parts: ChainPart[]; end: SgNode } {
  const parts: ChainPart[] = [];
  let current = start;
  for (;;) {
    const member = current.parent();
    if (member?.kind() !== "member_expression" || !same(member.field("object"), current) || member.children().some((c) => c.kind() === "optional_chain")) break;
    const prop = member.field("property");
    if (prop?.kind() !== "property_identifier") break;
    const outer = member.parent();
    const call = outer?.kind() === "call_expression" && same(outer.field("function"), member) ? outer : null;
    parts.push({ name: prop.text(), node: prop, member, call, args: call ? callArgs(call) : [], kind: kindOf(prop.text(), !!call) });
    current = call ?? member;
  }
  return { parts, end: current };
}

function build(style: Style, base: SgNode, baseName: SgNode | null, subject: SgNode | null, message: SgNode | null, parts: ChainPart[], end: SgNode, method: string | null, args: SgNode[]): Assertion {
  const flags = parts.filter((p) => p.kind === "flag").map((p) => p.name);
  return {
    style,
    node: end,
    base,
    baseName,
    subject,
    message,
    parts,
    flags,
    negated: flags.includes("not"),
    assertions: parts.filter((p) => p.kind === "assertion"),
    unknown: parts.filter((p) => p.kind === "unknown"),
    method,
    args,
    statement: end.parent()?.kind() === "expression_statement",
    comments: end.findAll({ rule: { kind: "comment" } }).length > 0,
  };
}

/** `expect`, `assert` or the module through an identifier or `chai.<x>`: the export, else null. */
function entryOf(callee: SgNode | null, r: Resolver): { name: string; id: SgNode } | null {
  const c = unwrap(callee);
  if (c?.kind() === "identifier") {
    const name = r.exportOf(c);
    return name ? { name, id: c } : null;
  }
  if (c?.kind() === "member_expression" && !c.children().some((x) => x.kind() === "optional_chain")) {
    const object = unwrap(c.field("object"));
    if (object?.kind() === "identifier" && r.exportOf(object) === "chai") return { name: c.field("property")?.text() ?? "", id: object };
  }
  return null;
}

/** Every assertion in `root`'s subtree, in source order. */
export function findAssertionsIn(root: SgNode, r: Resolver): Assertion[] {
  const out: Assertion[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    const fn = unwrap(call.field("function"));
    const entry = entryOf(fn, r);
    if (entry?.name === "expect") {
      const args = callArgs(call);
      const { parts, end } = chainFrom(call);
      out.push(build("expect", call, entry.id, args[0] ?? null, args[1] ?? null, parts, end, null, []));
      continue;
    }
    if (entry?.name === "assert") {
      const args = callArgs(call);
      out.push(build("assert", call, entry.id, args[0] ?? null, args[1] ?? null, [], call, null, args));
      continue;
    }
    // assert.equal(...), chai.assert.equal(...), should.exist(...), should.not.exist(...)
    if (fn?.kind() !== "member_expression") continue;
    let object = unwrap(fn.field("object"));
    let negated = false;
    if (object?.kind() === "member_expression" && object.field("property")?.text() === "not") {
      negated = true;
      object = unwrap(object.field("object"));
    }
    const owner = entryOf(object, r);
    if (!owner || (owner.name !== "assert" && owner.name !== "should") || (negated && owner.name !== "should")) continue;
    const args = callArgs(call);
    const method = fn.field("property")?.text() ?? null;
    const a = build("assert", call, owner.id, args[0] ?? null, null, [], call, method, args);
    if (negated) {
      a.negated = true;
      a.flags = ["not"];
    }
    out.push(a);
  }
  if (r.shouldEnabled) {
    for (const member of root.findAll({ rule: { kind: "member_expression", has: { field: "property", regex: "^should$" } } })) {
      const object = unwrap(member.field("object"));
      if (!object || member.children().some((c) => c.kind() === "optional_chain")) continue;
      if (object.kind() === "identifier" && r.exportOf(object)) continue; // chai.should, should.exist
      const { parts, end } = chainFrom(member);
      out.push(build("should", member, null, member.field("object"), null, parts, end, null, []));
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** `chai.use(plugin)` and `use(plugin)`. */
export function findPluginsIn(root: SgNode, r: Resolver, moduleOf: (id: SgNode) => string | null): Plugin[] {
  const out: Plugin[] = [];
  for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
    if (entryOf(call.field("function"), r)?.name !== "use") continue;
    const pluginNode = callArgs(call)[0] ?? null;
    const p = unwrap(pluginNode);
    let module: string | null = null;
    if (p?.kind() === "identifier") module = moduleOf(p);
    else if (p?.kind() === "call_expression" && p.field("function")?.text() === "require") {
      const arg = callArgs(p)[0];
      module = arg?.kind() === "string" ? arg.text().slice(1, -1) : null;
    } else if (p?.kind() === "member_expression") {
      const base = unwrap(p.field("object"));
      if (base?.kind() === "identifier") module = moduleOf(base);
    }
    out.push({ node: call, pluginNode, name: pluginNode?.text() ?? "", module });
  }
  return out;
}
