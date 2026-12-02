import type { Edit, SgNode } from "codemod/ast-grep";
import { vueRouter as vueRouter3, fileOf, liftEdits, sfcOf, type Splice } from "@codemod-models/vue-router-3";
import { vueRouter as vueRouter4 } from "@codemod-models/vue-router-4";
import type { CommitChange } from "codemod/workflow";

/** Something the migration leaves for a person: where, which API, and what to do. */
export interface ManualStep {
  /** The node the step is about (the .vue file's root for a template element). */
  node: SgNode;
  file: string;
  line: number;
  /** The Vue Router 3 API (`router.app`, `<router-link tag>`). */
  api: string;
  reason: string;
}

/** A helper's changes to one file: edits on script/template nodes, template splices, and steps left for a person. */
export interface Plan {
  edits: { node: SgNode; edit: Edit }[];
  splices: Splice[];
  manual: ManualStep[];
}

export function emptyPlan(): Plan {
  return { edits: [], splices: [], manual: [] };
}

export function mergePlans(plans: Plan[]): Plan {
  return {
    edits: plans.flatMap((p) => p.edits),
    splices: plans.flatMap((p) => p.splices),
    manual: plans.flatMap((p) => p.manual).sort((a, b) => a.line - b.line),
  };
}

/** Options the workflow learns from the project's routers. */
export interface MigrateOptions {
  /** The router's `linkActiveClass` (the class `<router-link>` gets while active), when the project sets it. */
  linkActiveClass?: string;
  /** The router's `linkExactActiveClass`. */
  linkExactActiveClass?: string;
}

/** The models: read with Vue Router 3, write with Vue Router 4. The files still declare vue-router 3. */
export function models() {
  return { v3: vueRouter3({ checkVersion: false }), v4: vueRouter4({ checkVersion: false }) };
}

/** Whether `root` is a .vue file's (or one of its blocks'). */
export function isVue(root: SgNode): boolean {
  const top = root.getRoot();
  return top.root().is("document") || top.filename().endsWith(".vue") || /@vue-block:\d+\*\/\s*$/.test(top.source());
}

/** A plan's edits and splices as Edits on the file. */
export function planEdits(root: SgNode, plan: Plan): CommitChange[] {
  if (!plan.edits.length && !plan.splices.length) return [];
  if (!isVue(root)) return dedupe(plan.edits.map((e) => e.edit));
  return liftEdits(dedupePairs(plan.edits), plan.splices, sfcOf(root).node);
}

function dedupe(edits: Edit[]): Edit[] {
  const seen = new Set<string>();
  return edits.filter((edit) => {
    const key = `${edit.startPos}:${edit.endPos}:${edit.insertedText}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function dedupePairs(pairs: { node: SgNode; edit: Edit }[]): { node: SgNode; edit: Edit }[] {
  const seen = new Set<string>();
  return pairs.filter(({ node, edit }) => {
    const key = `${node.getRoot().source().length}:${edit.startPos}:${edit.endPos}:${edit.insertedText}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/** Wrappers that don't change a value: `(x)`, `x as T`, `x!`. */
export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current && (current.is("parenthesized_expression") || current.is("as_expression") || current.is("non_null_expression"))) {
    current = namedChildren(current)[0] ?? null;
  }
  return current;
}

/** A string literal's value (no substitutions), or null. */
export function stringValue(node: SgNode | null | undefined): string | null {
  const value = strip(node);
  if (!value) return null;
  if (value.is("string")) return unquote(value.text());
  if (value.is("template_string") && !value.find({ rule: { kind: "template_substitution" } })) return unquote(value.text());
  return null;
}

/** A string literal with `like`'s quotes. */
export function quoted(like: SgNode | null, text: string): string {
  const quote = like?.text()[0] === "'" ? "'" : like?.text()[0] === "`" ? "`" : '"';
  return `${quote}${text.replace(new RegExp(quote, "g"), `\\${quote}`)}${quote}`;
}

/** An object entry's key: `name`, `"name"`. */
export function keyName(entry: SgNode): string | null {
  if (entry.is("shorthand_property_identifier")) return entry.text();
  const key = entry.field("key") ?? entry.field("name");
  if (!key) return null;
  return key.is("string") ? unquote(key.text()) : key.text();
}

export function entriesOf(object: SgNode | null | undefined): SgNode[] {
  if (!object?.is("object")) return [];
  return namedChildren(object).filter((c) => c.is("pair") || c.is("method_definition") || c.is("shorthand_property_identifier"));
}

export function entryOf(object: SgNode | null | undefined, key: string): SgNode | null {
  return entriesOf(object).find((e) => keyName(e) === key) ?? null;
}

/** The pair (or method, or shorthand) whose value is `value`, or null. */
export function entryHolding(value: SgNode): SgNode | null {
  const parent = value.parent();
  if (parent?.is("pair") && parent.field("value")?.id() === value.id()) return parent;
  if (value.is("method_definition") || value.is("shorthand_property_identifier")) return value;
  return null;
}

export function isFunction(node: SgNode | null | undefined): boolean {
  return !!node && (node.is("function_expression") || node.is("function") || node.is("arrow_function") || node.is("method_definition") || node.is("function_declaration"));
}

/** A function's parameter nodes. */
export function paramsOf(fn: SgNode): SgNode[] {
  const single = fn.field("parameter");
  if (single) return [single];
  return namedChildren(fn.field("parameters"));
}

/** A step for a person, at `node`. */
export function manual(node: SgNode, file: string, line: number, api: string, reason: string): ManualStep {
  return { node, file, line, api, reason };
}

/** `src/App.vue:12: <router-link tag>: why`. */
export function describe(step: ManualStep): string {
  return `${step.file}:${step.line}: ${step.api}: ${step.reason}`;
}

let imported: Map<string, string> | null = null;

/**
 * Runs `fn` importing each Vue Router 4 name at most once per file:
 * ensureImport() picks a fresh alias (`createRouter2`) when asked for a name
 * it already added, so a second router in a file would get one.
 */
export function importingOnce<T>(fn: () => T): T {
  const outer = imported;
  imported = outer ?? new Map();
  try {
    return fn();
  } finally {
    imported = outer;
  }
}

/** `name` imported from `vue-router` into `node`'s file (inside importingOnce, only the first time). */
export function importApi(node: SgNode, name: string): { name: string; edits: Edit[] } {
  const key = `${fileOf(node)}\0${name}`;
  const known = imported?.get(key);
  if (known) return { name: known, edits: [] };
  const result = models().v4.importApi(node, name);
  imported?.set(key, result.name);
  return result;
}

/**
 * The names imported under an alias in the current importingOnce() run:
 * ensureImport() takes `VueRouter.START_LOCATION`'s property as a use of the
 * name and imports `START_LOCATION as START_LOCATION2`, though the property
 * is what the migration replaces.
 */
export function importedAliases(): { name: string; local: string }[] {
  return [...(imported?.entries() ?? [])]
    .map(([key, local]) => ({ name: key.slice(key.indexOf("\0") + 1), local }))
    .filter(({ name, local }) => name !== local);
}
