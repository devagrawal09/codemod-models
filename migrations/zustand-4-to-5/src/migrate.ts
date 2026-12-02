import type { Edit, SgNode, SgRoot } from "codemod/ast-grep";
import { code, freshName, insertBefore, remove, replace } from "codemod/ast-edit";
import { DEFAULT_EXPORTS, zustand as zustand4, type Selector, type Store } from "@codemod-models/zustand-4";
import { MODULE_OF } from "@codemod-models/zustand-5";
import { args, isZustandModule, unquote, usesOf, where } from "./util.ts";

export type Change = Edit;

// Reads see the 4 code; names and modules the edits add come from the 5 model.
const { findSelectors, findStoreAccess, findStores, isApi } = zustand4();

// ---- What can migrate -----------------------------------------------------------------

/** Whether the bound store's hook is called with a custom equality function anywhere in the workspace. */
function needsEqualityFn(store: Store): boolean {
  if (store.api !== "create" || !store.nameNode) return false;
  return usesOf(store.nameNode).some((use) => {
    const call = use.parent();
    if (!call?.is("call_expression") || call.field("function")?.key() !== use.key()) return false;
    const equality = args(call)[1];
    return !!equality && !isApi(equality, "shallow");
  });
}

/** Whether a selector already works in Zustand 5 as written. */
function keepsWorking(selector: Selector): boolean {
  return selector.api === "useStoreWithEqualityFn" || selector.store?.api === "createWithEqualityFn";
}

/** Why a selector can't be rewritten for Zustand 5, naming the file and line, or null when it can. */
export function selectorProblem(selector: Selector): string | null {
  if (keepsWorking(selector)) return null;
  if (selector.equality === "shallow" && !selector.selectorNode) return `${where(selector.node)}: shallow with no selector`;
  if (selector.equality === "custom" && selector.api === "hook" && !selector.store) {
    return `${where(selector.node)}: an equality function on a store made outside the workspace; Zustand 5 needs that store made with createWithEqualityFn`;
  }
  if (!selector.equality && !selector.useShallowNode && selector.result === "computed") {
    return `${where(selector.selectorNode ?? selector.node)}: the selector returns new values on every call, and Zustand 5 re-renders forever on that; select the inputs and derive the rest outside the selector`;
  }
  return null;
}

/** What Zustand 5 breaks in `root`'s file that no helper rewrites, each naming the file and line. */
export function findUpgradeProblems(root: SgNode): { node: SgNode; message: string }[] {
  const program = root.getRoot().root();
  const out: { node: SgNode; message: string }[] = [];
  for (const statement of program.children().filter((s) => s.is("import_statement"))) {
    if (unquote(statement.field("source")?.text() ?? "") === "zustand/context") {
      out.push({ node: statement, message: `${where(statement)}: zustand/context is gone in 5; pass a createStore store through React context and read it with useStore` });
    }
  }
  for (const access of findStoreAccess(program)) {
    if (access.kind === "destroy") out.push({ node: access.node, message: `${where(access.node)}: destroy() is gone in 5; call the unsubscribe functions subscribe() returns` });
  }
  for (const selector of findSelectors(program)) {
    const problem = selectorProblem(selector);
    if (problem) out.push({ node: selector.node, message: problem });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** Whether `migrateSelector` can rewrite `selector`; `selectorProblem` says why not. */
export function canMigrateSelector(selector: Selector): boolean {
  return !selectorProblem(selector);
}

function fail(problem: string): never {
  throw new Error(problem);
}

// ---- The import plan ------------------------------------------------------------------

interface Plan {
  edits: Change[];
  useShallow: string;
  createWithEqualityFn: string;
  useStoreWithEqualityFn: string;
}

interface Specifier {
  imported: string;
  local: string;
  localNode: SgNode;
  type: boolean;
}

const plans = new WeakMap<SgRoot, Plan>();

function specifierText({ imported, local, type }: { imported: string; local: string; type?: boolean }): string {
  return `${type ? "type " : ""}${imported === local ? imported : `${imported} as ${local}`}`;
}

/** Named and default specifiers of an import, the default read as its named export. */
function specifiersOf(statement: SgNode, module: string): Specifier[] | null {
  const clause = statement.find({ rule: { kind: "import_clause" } });
  if (!clause) return [];
  if (clause.find({ rule: { kind: "namespace_import" } })) return null;
  const out: Specifier[] = [];
  for (const child of clause.children()) {
    if (child.is("identifier")) {
      const imported = DEFAULT_EXPORTS[module];
      if (!imported) return null;
      out.push({ imported, local: child.text(), localNode: child, type: false });
    }
  }
  for (const spec of clause.findAll({ rule: { kind: "import_specifier" } })) {
    const name = spec.field("name")!;
    const alias = spec.field("alias") ?? name;
    out.push({ imported: unquote(name.text()), local: alias.text(), localNode: alias, type: /^type\s/.test(spec.text()) });
  }
  return out;
}

function importText(specifiers: string[], from: string, like: SgNode | null): string {
  const quote = like?.field("source")?.text()[0] === "'" ? "'" : '"';
  const semi = like ? (like.text().trimEnd().endsWith(";") ? ";" : "") : ";";
  const typeOnly = like ? /^import\s+type\s/.test(like.text()) : false;
  return `import ${typeOnly ? "type " : ""}{ ${specifiers.join(", ")} } from ${quote}${from}${quote}${semi}`;
}

/** The callee node a store's creator is named by (the inner call's callee when curried). */
function creatorCallee(store: Store): SgNode {
  const call = store.curried ? store.node.field("function")! : store.node;
  return call.field("function")!;
}

function planFor(node: SgNode): Plan {
  const sgRoot = node.getRoot();
  const cached = plans.get(sgRoot);
  if (cached) return cached;
  const program = sgRoot.root();

  const selectors = findSelectors(program).filter((s) => !selectorProblem(s) && !keepsWorking(s));
  const wraps = selectors.filter((s) => s.equality === "shallow" || (!s.equality && !s.useShallowNode && s.result === "container"));
  const shallowArgs = new Set(selectors.filter((s) => s.equality === "shallow").map((s) => s.equalityFnNode!.key()));
  const storeCallees = new Set(findStores(program).filter(needsEqualityFn).map((s) => creatorCallee(s).key()));
  const useStoreCallees = new Set(selectors.filter((s) => s.equality === "custom" && s.api === "useStore").map((s) => s.node.field("function")!.key()));

  const statements = program
    .children()
    .filter((s) => s.is("import_statement") && isZustandModule(unquote(s.field("source")?.text() ?? "")));
  const byModule = new Map<string, { statement: SgNode; specs: string[] }>();
  const changed = new Set<string>();
  const dropped = new Set<string>();
  const skipped = new Set<string>();
  for (const statement of statements) {
    const module = unquote(statement.field("source")!.text());
    const specs = specifiersOf(statement, module);
    if (specs === null) {
      // A namespace import, or a default import Zustand 5 has no name for: left as is.
      skipped.add(statement.key());
      continue;
    }
    const uses = (s: Specifier) => usesOf(s.localNode);
    if (module === "zustand/context" && specs.some((s) => uses(s).length)) {
      fail(`${where(statement)}: zustand/context is gone in 5; pass a createStore store through React context and read it with useStore`);
    }
    const kept: string[] = [];
    const hadDefault = !!statement.find({ rule: { kind: "import_clause" } })?.children().some((c) => c.is("identifier"));
    for (const spec of specs) {
      const replaced =
        (spec.imported === "shallow" && shallowArgs) ||
        (spec.imported === "create" && storeCallees) ||
        (spec.imported === "useStore" && useStoreCallees) ||
        null;
      const all = uses(spec);
      if (replaced && all.length && all.every((u) => replaced.has(u.key()))) {
        dropped.add(spec.local);
        continue;
      }
      kept.push(specifierText(spec));
    }
    if (hadDefault || kept.length !== specs.length) changed.add(statement.key());
    if (!byModule.has(module)) byModule.set(module, { statement, specs: kept });
    else {
      byModule.get(module)!.specs.push(...kept);
      changed.add(statement.key());
      changed.add(byModule.get(module)!.statement.key());
    }
  }

  // Names the helpers add. A dropped name is free for its replacement.
  const fresh = (name: string) => (dropped.has(name) ? name : freshName(program, name));
  const existing = (modules: string[], imported: string) => {
    for (const module of modules) {
      const found = byModule.get(module)?.specs.find((s) => s === imported || s.startsWith(`${imported} as `));
      if (found) return found.split(" as ").pop()!;
    }
    return null;
  };
  const added = new Map<string, string[]>();
  const need = (module: string, imported: string, wanted: boolean, also: string[] = []): string => {
    if (!wanted) return imported;
    const local = existing([module, ...also], imported);
    if (local) return local;
    const name = fresh(imported);
    added.set(module, [...(added.get(module) ?? []), specifierText({ imported, local: name })]);
    return name;
  };
  const plan: Plan = {
    edits: [],
    useShallow: need(MODULE_OF.useShallow, "useShallow", wraps.length > 0, ["zustand/react/shallow"]),
    createWithEqualityFn: need(MODULE_OF.createWithEqualityFn, "createWithEqualityFn", storeCallees.size > 0),
    useStoreWithEqualityFn: need(MODULE_OF.useStoreWithEqualityFn, "useStoreWithEqualityFn", useStoreCallees.size > 0),
  };

  // Every changed statement is rewritten whole, and new modules go into the first one's text,
  // so no two edits touch the same import.
  const anchor = statements[0] ?? null;
  const newStatements: string[] = [];
  for (const [module, names] of added) {
    const entry = byModule.get(module);
    if (entry) {
      entry.specs.push(...names);
      changed.add(entry.statement.key());
    } else newStatements.push(importText(names, module, anchor));
  }
  for (const statement of statements) {
    const isAnchor = statement.key() === anchor?.key();
    if (!changed.has(statement.key()) && !(isAnchor && newStatements.length)) continue;
    const module = unquote(statement.field("source")!.text());
    const entry = byModule.get(module);
    const texts: string[] = [];
    if (skipped.has(statement.key())) texts.push(statement.text());
    else if (entry?.statement.key() === statement.key()) {
      const unique = [...new Set(entry.specs)];
      if (unique.length) texts.push(importText(unique, module, statement));
    } // else: a second import of a module whose names moved into the first
    if (isAnchor) texts.push(...newStatements);
    plan.edits.push(texts.length ? replace(statement, texts.join("\n")) : remove(statement));
  }
  if (!anchor && newStatements.length) plan.edits.push(insertBefore(program.children()[0]!, newStatements.join("\n")));
  plans.set(sgRoot, plan);
  return plan;
}

// ---- Edit helpers ---------------------------------------------------------------------

/**
 * Zustand 4 imports → 5: default imports become named (`import create from
 * "zustand"` → `import { create } from "zustand"`, and the same for
 * `zustand/vanilla` and `zustand/shallow`), names the other helpers replace
 * everywhere in the file are dropped (`shallow`, `create`, `useStore`), and
 * the names they use are added (`useShallow`, `createWithEqualityFn`,
 * `useStoreWithEqualityFn`). Commit it together with them: they share its names.
 *
 * @throws when the file uses `zustand/context`, which 5 removed.
 */
export function migrateImports(root: SgNode): Change[] {
  return planFor(root).edits;
}

/**
 * A selector that breaks or changes in Zustand 5 → one that works:
 * - `useBear(sel, shallow)` → `useBear(useShallow(sel))`, and the same for `useStore(api, sel, shallow)`.
 * - `useStore(api, sel, eq)` → `useStoreWithEqualityFn(api, sel, eq)`.
 * - A selector that returns a new object or array of state values
 *   (`(s) => ({ a: s.a })`) → wrapped in `useShallow`, since 5 re-renders forever on it.
 * A bound hook with a custom equality function needs nothing here: `migrateStore`
 * makes its store with `createWithEqualityFn`. Commit with `migrateImports`.
 *
 * @throws for a selector that returns new values every call (`s.xs.map(...)`),
 * and for a custom equality function on a store made outside the workspace.
 */
export function migrateSelector(selector: Selector): Change[] {
  const problem = selectorProblem(selector);
  if (problem) fail(problem);
  if (keepsWorking(selector)) return [];
  const plan = planFor(selector.node);
  const wrap = selector.equality === "shallow" || (!selector.equality && !selector.useShallowNode && selector.result === "container");
  if (wrap) {
    const template = selector.api === "hook" ? `$CALLEE(${plan.useShallow}($SELECTOR))` : `$CALLEE($STORE, ${plan.useShallow}($SELECTOR))`;
    const values = { CALLEE: selector.node.field("function")!, STORE: selector.storeNode, SELECTOR: selector.selectorNode! };
    return [replace(selector.node, code(template, values))];
  }
  if (selector.equality === "custom" && selector.api === "useStore") {
    return [replace(selector.node.field("function")!, plan.useStoreWithEqualityFn)];
  }
  return [];
}

/**
 * A `create` store whose hook is called with a custom equality function
 * somewhere in the workspace → made with `createWithEqualityFn` from
 * `zustand/traditional`, the only Zustand 5 hook that takes one. Empty for
 * any other store. Commit with `migrateImports`.
 */
export function migrateStore(store: Store): Change[] {
  if (!needsEqualityFn(store)) return [];
  return [replace(creatorCallee(store), planFor(store.node).createWithEqualityFn)];
}
