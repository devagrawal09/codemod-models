// Recognizing Pydantic through import bindings: `from pydantic import X`,
// `from pydantic.fields import Field as F`, `import pydantic`,
// `import pydantic as pd`, `pydantic_core`, `pydantic_settings`, workspace re-exports and
// module-level aliases. Never by bare name. `pydantic.v1` serves Pydantic 1
// and is never read.

import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { namedChildren, perFile, strip } from "./syntax.ts";

/** The modules that serve Pydantic 2: `pydantic`, `pydantic_core` and the companion `pydantic_settings`. */
let modules: readonly string[] = ["pydantic", "pydantic_core", "pydantic_settings"];

export function useModules(list: readonly string[]): void {
  modules = list;
}

export function currentModules(): readonly string[] {
  return modules;
}

/** Whether `module` is a Pydantic 2 module (a root or one of its submodules, other than `pydantic.v1`). */
export function isPydanticModule(module: string): boolean {
  if (module === "pydantic.v1" || module.startsWith("pydantic.v1.")) return false;
  return modules.some((root) => module === root || module.startsWith(`${root}.`));
}

/** Pydantic 2's submodules: `pydantic.fields` is a module, not a name in `pydantic`. */
export const SUBMODULES = new Set([
  "alias_generators", "aliases", "annotated_handlers", "class_validators", "color", "config", "dataclasses",
  "datetime_parse", "decorator", "deprecated", "env_settings", "error_wrappers", "errors", "experimental",
  "fields", "functional_serializers", "functional_validators", "generics", "json", "json_schema", "main",
  "mypy", "networks", "parse", "plugin", "root_model", "schema", "tools", "type_adapter", "types", "typing",
  "utils", "v1", "validate_call_decorator", "validators", "version", "warnings", "sources", "core_schema",
]);

/**
 * A Pydantic export a node refers to. `name` is `"*"` for a module itself
 * (`import pydantic`, `from pydantic import fields`), and dotted for a
 * member of an export (`Extra.forbid`).
 */
export interface ApiRef {
  /** The module it is imported from: `pydantic`, `pydantic.fields`, `pydantic_settings`. */
  module: string;
  /** The export: `BaseModel`, `Field`, `constr`, `Extra.forbid`, or `"*"` for a module. */
  name: string;
}

/**
 * The Pydantic export `expr` refers to: a name bound to an import from a
 * Pydantic 2 module (through aliases, workspace re-exports and module-level
 * assignments), or an attribute of such a module (`pydantic.BaseModel`,
 * `Extra.forbid`). Null for anything else, including a
 * local class that happens to be named `BaseModel`.
 */
export function apiOf(expr: SgNode | null | undefined): ApiRef | null {
  const ref = rawApiOf(expr, 0);
  return ref && isPydanticModule(ref.module) ? ref : null;
}

/** The export's name when `expr` refers to one of `names`, else null. */
export function apiNamed(expr: SgNode | null | undefined, names: ReadonlySet<string> | readonly string[]): string | null {
  const ref = apiOf(expr);
  if (!ref) return null;
  const list = names instanceof Set ? names : new Set(names as readonly string[]);
  return list.has(ref.name) ? ref.name : null;
}

function rawApiOf(expr: SgNode | null | undefined, depth: number): ApiRef | null {
  const node = strip(expr);
  if (!node || depth > 8) return null;
  if (node.is("attribute")) {
    const object = rawApiOf(node.field("object"), depth + 1);
    const attribute = node.field("attribute")?.text();
    if (!object || !attribute) return null;
    if (object.name === "*") {
      return SUBMODULES.has(attribute) ? { module: `${object.module}.${attribute}`, name: "*" } : { module: object.module, name: attribute };
    }
    return { module: object.module, name: `${object.name}.${attribute}` };
  }
  if (!node.is("identifier")) return null;
  if (!importedNames(node).has(node.text())) return null;
  return bindingOf(node, depth);
}

/** Names a file binds by imports or module-level assignments: the only names that can refer to Pydantic. */
const importedNames = perFile((root) => {
  const names = new Set<string>();
  for (const statement of root.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "import_from_statement" }] } })) {
    for (const child of namedChildren(statement)) {
      if (statement.is("import_from_statement") && child === statement.field("module_name")) continue;
      if (child.is("aliased_import")) names.add(child.field("alias")?.text() ?? "");
      else if (child.is("dotted_name")) names.add(namedChildren(child)[0]?.text() ?? child.text());
      else if (child.is("wildcard_import")) names.add("*");
    }
  }
  for (const statement of namedChildren(root)) {
    const assignment = statement.is("expression_statement") ? namedChildren(statement)[0] : null;
    const left = assignment?.is("assignment") ? assignment.field("left") : null;
    if (left?.is("identifier")) names.add(left.text());
  }
  if (names.has("*")) return { has: () => true } as unknown as Set<string>;
  return names;
});

function moduleNameOf(statement: SgNode): string {
  return statement.field("module_name")?.text() ?? "";
}

function bindingOf(name: SgNode, depth: number): ApiRef | null {
  const definition = symbols("python").definition.get(name)?.[0];
  if (!definition) return null;
  const node = definition.node;

  // The installed package itself, when the workspace has it in a virtualenv.
  const file = node.getRoot().filename();
  const installed = /(?:^|\/)site-packages\/(pydantic(?:_core|_settings)?(?:\/[a-z_0-9]+)*)\.pyi?$/.exec(file);
  if (installed) {
    const path = installed[1].replace(/\/__init__$/, "").replace(/\//g, ".");
    const exported = definition.exportName ?? name.text();
    return { module: path, name: exported };
  }

  const statement = node.is("import_from_statement") || node.is("import_statement")
    ? node
    : node.ancestors().find((a) => a.is("import_from_statement") || a.is("import_statement") || a.is("block") || a.is("module"));
  if (statement?.is("import_from_statement")) {
    const module = moduleNameOf(statement);
    if (module.startsWith(".")) return null;
    const imported = importedNameOf(node, name.text());
    if (SUBMODULES.has(imported) && /^pydantic(?:_core|_settings)?(?:\.|$)/.test(module)) return { module: `${module}.${imported}`, name: "*" };
    return { module, name: imported };
  }
  if (statement?.is("import_statement")) {
    // `import pydantic`, `import pydantic.v1` bind `pydantic`; `import pydantic.v1 as p1` binds the whole path.
    const aliased = node.is("aliased_import") ? node : node.ancestors().find((a) => a.is("aliased_import"));
    if (aliased) return { module: aliased.field("name")?.text() ?? "", name: "*" };
    const dotted = node.is("dotted_name") ? node : node.ancestors().find((a) => a.is("dotted_name"));
    return { module: namedChildren(dotted)[0]?.text() ?? name.text(), name: "*" };
  }

  // Module-level aliases: `Model = pydantic.BaseModel`.
  const assignment = node.parent();
  if (assignment?.is("assignment") && assignment.field("left")?.text() === node.text() && !assignment.field("type")) {
    return rawApiOf(assignment.field("right"), depth + 1);
  }
  return null;
}

function importedNameOf(node: SgNode, local: string): string {
  const aliased = node.is("aliased_import") ? node : node.ancestors().find((a) => a.is("aliased_import"));
  if (aliased) return aliased.field("name")?.text() ?? local;
  if (node.is("dotted_name")) return node.text();
  return local;
}

/**
 * Pydantic imports in `node`'s subtree: one record per statement that
 * imports from a Pydantic 2 module.
 */
export interface Import {
  node: SgNode;
  /** `from` for `from m import ...`, `module` for `import m`. */
  kind: "from" | "module";
  module: string;
  names: ImportedName[];
}

export interface ImportedName {
  /** The `dotted_name` or `aliased_import`. */
  node: SgNode;
  /** The export (`Field`), or the module for `import m`. */
  name: string;
  /** The local name (`F` in `Field as F`). */
  local: string;
}

export function findImports(node: SgNode): Import[] {
  const out: Import[] = [];
  for (const statement of node.findAll({ rule: { any: [{ kind: "import_statement" }, { kind: "import_from_statement" }] } })) {
    if (statement.is("import_from_statement")) {
      const module = moduleNameOf(statement);
      if (!isPydanticModule(module)) continue;
      const moduleNode = statement.field("module_name");
      const names = namedChildren(statement)
        .filter((c) => c !== moduleNode && !sameRange(c, moduleNode) && (c.is("dotted_name") || c.is("aliased_import") || c.is("wildcard_import")))
        .map((c) => ({
          node: c,
          name: c.is("aliased_import") ? c.field("name")?.text() ?? "" : c.text(),
          local: c.is("aliased_import") ? c.field("alias")?.text() ?? "" : c.text(),
        }));
      out.push({ node: statement, kind: "from", module, names });
    } else {
      const names = namedChildren(statement)
        .map((c) => {
          const module = c.is("aliased_import") ? c.field("name")?.text() ?? "" : c.text();
          const local = c.is("aliased_import") ? c.field("alias")?.text() ?? "" : module.split(".")[0];
          return { node: c, name: module, local };
        })
        .filter((n) => isPydanticModule(n.name));
      if (names.length) out.push({ node: statement, kind: "module", module: names[0].name, names });
    }
  }
  return out;
}

function sameRange(a: SgNode, b: SgNode | null): boolean {
  if (!b) return false;
  return a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}

export interface ApiUse {
  /** The identifier or attribute chain that names the export. */
  node: SgNode;
  module: string;
  name: string;
}

/**
 * Every place under `node` that names a Pydantic export outside an import
 * statement: `BaseModel` in a class's bases, `Field(...)`'s callee,
 * `pydantic.EmailStr` in an annotation, `Extra.forbid`. The longest chain
 * that resolves is reported once.
 */
export function findApiUses(node: SgNode): ApiUse[] {
  const names = importedNames(node);
  const out: ApiUse[] = [];
  for (const id of node.findAll({ rule: { kind: "identifier" } })) {
    if (!names.has(id.text())) continue;
    const parent = id.parent();
    if (parent?.is("attribute") && parent.field("attribute") && sameRange(parent.field("attribute") as SgNode, id)) continue;
    if (id.ancestors().some((a) => a.is("import_statement") || a.is("import_from_statement"))) continue;
    if (parent?.is("keyword_argument") && parent.field("name") && sameRange(parent.field("name") as SgNode, id)) continue;
    if (parent?.is("assignment") && parent.field("left") && sameRange(parent.field("left") as SgNode, id)) continue;
    let best: { node: SgNode; ref: ApiRef } | null = null;
    let current: SgNode = id;
    for (;;) {
      const ref = rawApiOf(current, 0);
      if (!ref) break;
      if (isPydanticModule(ref.module)) best = { node: current, ref };
      const up = current.parent();
      if (!up?.is("attribute") || !sameRange(up.field("object") as SgNode, current)) break;
      current = up;
    }
    if (best && best.ref.name !== "*") out.push({ node: best.node, module: best.ref.module, name: best.ref.name });
  }
  return out;
}
