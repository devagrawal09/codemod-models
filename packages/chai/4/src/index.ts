// @codemod-models/chai-4: Chai 4 for jssg codemods.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { fileOf, named, stringValue, topLevel } from "./ast.ts";
import {
  CHAINABLE,
  chainFrom,
  findAssertionsIn,
  findPluginsIn,
  FLAGS,
  LANGUAGE_CHAINS,
  METHOD_ASSERTIONS,
  PROPERTY_ASSERTIONS,
  type Assertion,
  type ChainPart,
  type PartKind,
  type Plugin,
  type Resolver,
  type Style,
} from "./assertions.ts";
import { EXPORTS, exportOf, findImportsIn, findOpaqueBindingsIn, importStatements, moduleOf, MODULE, REGISTER, registeredGlobals, type Import, type OpaqueBinding } from "./bindings.ts";
import { findProjects, projectOf, type Project } from "./version.ts";

export type { Assertion, ChainPart, Import, OpaqueBinding, PartKind, Plugin, Project, Style };
export { CHAINABLE, EXPORTS, FLAGS, LANGUAGE_CHAINS, METHOD_ASSERTIONS, PROPERTY_ASSERTIONS, REGISTER };

/** One reference to a Chai binding, with the assertion or plugin call it starts (if any). */
export interface ChaiUse {
  node: SgNode;
  /** The export it refers to (`expect`, `assert`, `should`, `use`), or `chai` for the module. */
  name: string;
  /** The assertion it starts, by index into `findAssertions` of the same node; null when it starts none. */
  assertion: number | null;
  /** It is the callee (or object) of a `use(...)` call. */
  plugin: boolean;
}

export interface ChaiOptions {
  /**
   * Check that each file's project declares Chai 4 and throw when it
   * doesn't. Default true; false reads the file as Chai 4 anyway.
   */
  checkVersion?: boolean;
  /** Names to read as Chai's globals when nothing in the file declares them (`["expect"]` when a runner's setup registers it). The file's `chai/register-*` imports add theirs. */
  globals?: string[];
  /** Read `x.should...` as assertions even if the file never calls `should()`. Default: only when it does, or imports `chai/register-should`. */
  should?: boolean;
}

/**
 * Chai 4's view of the target, for the step it is called in. Helpers take a
 * node (or path) and work on that file. It throws when the file's package
 * declares another major of chai, unless `{ checkVersion: false }`.
 */
export function chai(options: ChaiOptions = {}) {
  for (const key of Object.keys(options)) if (!["checkVersion", "globals", "should"].includes(key)) throw new Error(`chai: unknown option ${key}`);
  const check = options.checkVersion !== false;
  const project = (node: SgNode | string): Project => projectOf(typeof node === "string" ? node : fileOf(node), check);
  const resolver = (node: SgNode): Resolver & { imports: Import[] } => {
    const imports = findImportsIn(node);
    const globals = new Set([...(options.globals ?? []), ...registeredGlobals(node)]);
    const resolve = (id: SgNode) => exportOf(id, imports, globals);
    let shouldEnabled = options.should === true || globals.has("should") || imports.some((i) => i.name === "should" && i.kind !== "import");
    if (!shouldEnabled) {
      // should() called through a named import or the module: chai.should(), should()
      for (const call of node.getRoot().root().findAll({ rule: { kind: "call_expression" } })) {
        const fn = call.field("function");
        if (fn?.kind() === "identifier" && resolve(fn) === "should") shouldEnabled = true;
        if (fn?.kind() === "member_expression" && fn.field("property")?.text() === "should" && fn.field("object")?.kind() === "identifier" && resolve(fn.field("object")!) === "chai") shouldEnabled = true;
      }
    }
    return { exportOf: resolve, shouldEnabled, imports };
  };
  const assertions = (node: SgNode): Assertion[] => (project(node), findAssertionsIn(node, resolver(node)));

  return {
    // ── Projects ──
    /** The packages in the target declaring Chai 4 (any major, with `checkVersion: false`). */
    findProjects: (): Project[] => findProjects(check),
    projectOf: project,

    // ── Bindings ──
    /** Chai's bindings in `node`'s file: named imports and requires, the module (`chai`), and members read off it. */
    findImports: (node: SgNode): Import[] => (project(node), findImportsIn(node)),
    /** Side-effect imports (`chai/register-should`), deep imports, other `require("chai")` uses, `import("chai")`. */
    findOpaqueBindings: (node: SgNode): OpaqueBinding[] => (project(node), findOpaqueBindingsIn(node)),
    /** The Chai export an identifier refers to (`expect`, `assert`, `should`, `use`, or `chai` for the module), or null. */
    exportOf: (identifier: SgNode): string | null => resolver(identifier).exportOf(identifier),
    /** Whether `x.should` chains in `node`'s file are Chai assertions. */
    shouldEnabled: (node: SgNode): boolean => resolver(node).shouldEnabled,
    /** Every reference to a Chai binding in `node`'s subtree, with the assertion it starts. */
    findUses: (node: SgNode): ChaiUse[] => {
      project(node);
      const r = resolver(node);
      const all = findAssertionsIn(node, r);
      const plugins = findPluginsIn(node, r, moduleOf);
      const out: ChaiUse[] = [];
      for (const id of node.findAll({ rule: { kind: "identifier" } })) {
        const parent = id.parent();
        const at = id.range().start.index;
        if (parent?.kind() === "import_specifier" || parent?.kind() === "import_clause" || parent?.kind() === "namespace_import") continue;
        if (parent?.kind() === "variable_declarator" && parent.field("name")?.range().start.index === at) continue;
        if (parent?.kind() === "pair_pattern" && parent.field("value")?.range().start.index === at) continue;
        const name = r.exportOf(id);
        if (!name) continue;
        const assertion = all.findIndex((a) => a.baseName?.range().start.index === at);
        const plugin = plugins.some((p) => p.node.field("function")!.range().start.index === at);
        out.push({ node: id, name, assertion: assertion >= 0 ? assertion : null, plugin });
      }
      return out;
    },

    // ── Assertions ──
    /** Every assertion in `node`'s subtree, in source order: `expect(...)` and `x.should` chains parsed into parts, and assert calls. */
    findAssertions: assertions,
    /** The chain read outwards from any node (`expect(x)` from a custom helper, say). */
    chainFrom: (node: SgNode): { parts: ChainPart[]; end: SgNode } => chainFrom(node),
    /** `chai.use(plugin)` calls, with the module the plugin comes from when the file says. */
    findPlugins: (node: SgNode): Plugin[] => (project(node), findPluginsIn(node, resolver(node), moduleOf)),

    // ── Edits ──
    /** Import `names` from `chai` in `node`'s file: into its named import, else a new statement first. */
    ensureImports: (node: SgNode, names: string[]): CommitChange[] => {
      project(node);
      for (const name of names) if (!EXPORTS.has(name)) throw new Error(`chai: ${name} isn't a chai export`);
      const have = new Set(findImportsIn(node).filter((i) => i.kind === "import" && !i.typeOnly).map((i) => i.name));
      const missing = names.filter((n, i) => !have.has(n) && names.indexOf(n) === i);
      if (!missing.length) return [];
      const statement = importStatements(node).find((s) => !s.children().some((c) => c.kind() === "type") && s.find({ rule: { kind: "named_imports" } }));
      if (statement) {
        const group = statement.find({ rule: { kind: "named_imports" } })!;
        const specs = named(group);
        if (specs.length) return [replace(specs.at(-1)!, `${specs.at(-1)!.text()}, ${missing.join(", ")}`)];
        return [replace(group, `{ ${missing.join(", ")} }`)];
      }
      const text = `import { ${missing.join(", ")} } from "${MODULE}";`;
      const first = topLevel(node).find((s) => s.kind() !== "hash_bang_line" && !(s.kind() === "expression_statement" && stringValue(named(s)[0]) !== null));
      if (first) return [insertBefore(first, text)];
      const root = node.getRoot().root();
      return [replace(root, root.text() + (root.text() && !root.text().endsWith("\n") ? "\n" : "") + text + "\n")];
    },
  };
}

export type Chai4 = ReturnType<typeof chai>;
