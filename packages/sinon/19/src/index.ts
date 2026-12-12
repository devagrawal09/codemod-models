// @codemod-models/sinon-19: Sinon 19 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { fileOf, named, stringValue, topLevel } from "./ast.ts";
import { exportOf, findImportsIn, findOpaqueBindingsIn, importStatements, MODULE, type Import, type OpaqueBinding } from "./bindings.ts";
import {
  BEHAVIORS,
  CREATORS,
  findDoublesIn,
  findRestoresIn,
  findSandboxesIn,
  HISTORY,
  RESETS,
  RESTORES,
  restoresOf,
  usesOf,
  type Behavior,
  type Double,
  type DoubleKind,
  type DoubleUse,
  type Resolver,
  type Restore,
  type Sandbox,
  type UseCategory,
} from "./doubles.ts";
import { findProjects, projectOf, type Project } from "./version.ts";

export type { Behavior, Double, DoubleKind, DoubleUse, Import, OpaqueBinding, Project, Restore, Sandbox, UseCategory };
export { BEHAVIORS, CREATORS, HISTORY, RESETS, RESTORES };

/** Sinon's named exports the model knows. */
export const EXPORTS = new Set([
  "stub", "spy", "fake", "mock", "replace", "replaceGetter", "replaceSetter", "define", "createStubInstance", "createSandbox", "restore",
  "verifyAndRestore", "reset", "resetHistory", "resetBehavior", "verify", "match", "assert", "useFakeTimers", "clock", "expectation", "promise",
  "addBehavior", "setFormatter", "fakeServer", "fakeXhr", "timers",
]);

/** One reference to a Sinon binding, with the double, sandbox or restore it makes (if any). */
export interface SinonUse {
  node: SgNode;
  /** The export (`stub`, `createSandbox`), or `sinon` for the module. */
  name: string;
  /** The member read off the module: `stub` in `sinon.stub`; null when the name is used whole. */
  member: string | null;
  double: number | null;
  sandbox: number | null;
  restore: number | null;
}

export interface SinonOptions {
  /**
   * Check that each file's project declares Sinon 19 and throw when it
   * doesn't. Default true; false reads the file as Sinon 19 anyway.
   */
  checkVersion?: boolean;
}

/**
 * Sinon 19's view of the target, for the step it is called in. Helpers
 * take a node (or path) and work on that file. It throws when the file's
 * package declares another major of sinon, unless `{ checkVersion: false }`.
 */
export function sinon(options: SinonOptions = {}) {
  for (const key of Object.keys(options)) if (key !== "checkVersion") throw new Error(`sinon: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const resolver = (node: SgNode): Resolver => {
    const imports = findImportsIn(node);
    return { exportOf: (id) => exportOf(id, imports) };
  };
  const read = (node: SgNode) => {
    project(node);
    const r = resolver(node);
    const sandboxes = findSandboxesIn(node, r);
    const doubles = findDoublesIn(node, r, sandboxes);
    const restores = findRestoresIn(node, r, sandboxes, doubles);
    return { r, sandboxes, doubles, restores };
  };

  return {
    // ── Projects ──
    findProjects: (): Project[] => findProjects(check),
    projectOf: project,

    // ── Bindings ──
    /** Sinon's bindings in `node`'s file: the module (`sinon`) and named exports, imported or required. */
    findImports: (node: SgNode): Import[] => (project(node), findImportsIn(node)),
    /** Side-effect imports, other `require("sinon")` uses, `import("sinon")`. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The Sinon export an identifier refers to (`stub`, or `sinon` for the module), or null. */
    exportOf: (identifier: SgNode): string | null => resolver(identifier).exportOf(identifier),
    /** Every reference to a Sinon binding in `node`'s subtree, with what it makes. */
    findUses: (node: SgNode): SinonUse[] => {
      const { r, sandboxes, doubles, restores } = read(node);
      const out: SinonUse[] = [];
      const at = (n: SgNode | null | undefined, id: SgNode) => !!n && n.range().start.index <= id.range().start.index && id.range().end.index <= n.range().end.index;
      for (const id of node.findAll({ rule: { kind: "identifier" } })) {
        const parent = id.parent();
        const k = parent?.kind();
        if (k === "import_specifier" || k === "import_clause" || k === "namespace_import") continue;
        if (k === "variable_declarator" && parent!.field("name")?.range().start.index === id.range().start.index) continue;
        if (k === "pair_pattern" && parent!.field("value")?.range().start.index === id.range().start.index) continue;
        const name = r.exportOf(id);
        if (!name) continue;
        const member = k === "member_expression" && parent!.field("object")?.range().start.index === id.range().start.index ? (parent!.field("property")?.text() ?? null) : null;
        const owns = (call: SgNode) => at(call.field("function"), id);
        out.push({
          node: id,
          name,
          member,
          double: doubles.find((d) => owns(d.node))?.index ?? null,
          sandbox: sandboxes.find((s) => owns(s.node))?.index ?? null,
          restore: (() => {
            const i = restores.findIndex((x) => owns(x.node));
            return i >= 0 ? i : null;
          })(),
        });
      }
      return out;
    },

    // ── Doubles ──
    /** `sinon.createSandbox()` calls, with where each is stored. */
    findSandboxes: (node: SgNode): Sandbox[] => read(node).sandboxes,
    /** Stubs, spies, fakes, mocks and replacements, from Sinon, its named exports or a sandbox, with their chained behaviors and binding. */
    findDoubles: (node: SgNode): Double[] => read(node).doubles,
    /** Later references to a double's binding in `node`'s subtree: calls, behaviors, call history, assertions, restores, resets. */
    usesOf: (double: Double, node: SgNode): DoubleUse[] => usesOf(double, node, resolver(node)),
    /** `stub.restore()`, `obj.method.restore()`, `sandbox.restore()`, `sinon.restore()` and `verifyAndRestore()`. */
    findRestores: (node: SgNode): Restore[] => read(node).restores,
    /** The restores (from `findRestores` of the same node) that restore `double`. */
    restoresOf: (double: Double, restores: Restore[]): Restore[] => restoresOf(double, restores),
    /** Doubles that replace something on an object and that nothing in `node`'s subtree restores. */
    findUnrestored: (node: SgNode): Double[] => {
      const { doubles, restores } = read(node);
      return doubles.filter((d) => d.needsRestore && !restoresOf(d, restores).length);
    },

    // ── Edits ──
    /** Import `names` from `sinon` in `node`'s file: into its named import, else a new statement first. */
    ensureImports: (node: SgNode, names: string[]): CommitChange[] => {
      project(node);
      for (const name of names) if (!EXPORTS.has(name)) throw new Error(`sinon: ${name} isn't a sinon export the model knows`);
      const have = new Set(findImportsIn(node).filter((i) => i.kind === "import" && !i.typeOnly).map((i) => i.name));
      const missing = names.filter((n, i) => !have.has(n) && names.indexOf(n) === i);
      if (!missing.length) return [];
      const statement = importStatements(node).find((s) => !s.children().some((c) => c.kind() === "type") && s.find({ rule: { kind: "named_imports" } }));
      if (statement) {
        const specs = named(statement.find({ rule: { kind: "named_imports" } })!);
        if (specs.length) return [replace(specs.at(-1)!, `${specs.at(-1)!.text()}, ${missing.join(", ")}`)];
      }
      const text = `import { ${missing.join(", ")} } from "${MODULE}";`;
      const first = topLevel(node).find((s) => s.kind() !== "hash_bang_line" && !(s.kind() === "expression_statement" && stringValue(named(s)[0]) !== null));
      if (first) return [insertBefore(first, text)];
      const root = node.getRoot().root();
      return [replace(root, root.text() + (root.text() && !root.text().endsWith("\n") ? "\n" : "") + text + "\n")];
    },
  };
}

export type Sinon19 = ReturnType<typeof sinon>;
