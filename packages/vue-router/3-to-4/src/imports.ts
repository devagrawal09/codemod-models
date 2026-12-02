// Imports: the router class's default import goes (Vue Router 4 has no
// default export), Vue Router 3's type names become Vue Router 4's,
// `vue-router/composables` becomes `vue-router`, and an import left unused
// by a removed `Vue.use(VueRouter)` goes.

import type { Edit, SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";

import { emptyPlan, manual, namedChildren, unquote, type Plan } from "./shared.ts";
import { fileOf, lineAt, scriptRoots } from "@codemod-models/vue-router-3";

/** Vue Router 3 type names and their Vue Router 4 names (the migration guide's table, and the ones it implies). */
export const RENAMED_TYPES: Record<string, string> = {
  RouteConfig: "RouteRecordRaw",
  Route: "RouteLocationNormalized",
  Location: "RouteLocation",
  RawLocation: "RouteLocationRaw",
  RedirectOption: "RouteRecordRedirectOption",
  RouteRecord: "RouteRecordNormalized",
};

/** Vue Router 3 exports with no Vue Router 4 counterpart. */
export const REMOVED_EXPORTS = ["Position", "PositionResult", "RouterMode", "ErrorHandler", "RoutePropsFunction", "RouteConfigSingleView", "RouteConfigMultipleViews", "version"];

/**
 * Import edits for `root`'s scripts. `receivers` are names `Vue.use(VueRouter)`
 * was called on; their imports go when nothing else uses them. `stillUsed`
 * says whether the router class is still read once the rest is migrated
 * (by default, whether `root` reads it).
 */
export function importsPlan(root: SgNode, receivers: readonly string[] = [], stillUsed?: (name: string) => boolean): Plan {
  const plan = emptyPlan();
  for (const script of scriptRoots(root)) {
    const add = (node: SgNode, edit: Edit) => plan.edits.push({ node, edit });
    const typeRenames = new Map<string, string>();
    let routerClass: string | null = null;
    let removedImport: number | null = null;
    for (const statement of script.children().filter((s) => s.is("import_statement"))) {
      const source = statement.field("source")!;
      const module = unquote(source.text());
      if (module === "vue-router/composables") {
        add(source, replace(source, source.text().replace("vue-router/composables", "vue-router")));
        continue;
      }
      if (module !== "vue-router") continue;
      const clause = statement.children().find((c) => c.is("import_clause"));
      const parts = namedChildren(clause);
      const named = parts.find((p) => p.is("named_imports"));
      const defaultName = parts.find((p) => p.is("identifier"));
      if (defaultName) {
        routerClass = defaultName.text();
        if (stillUsed ? stillUsed(routerClass) : valueUses(script, routerClass).length > 0) {
          // Whatever still uses the class is listed where it is.
          plan.manual.push(manual(defaultName, fileOf(defaultName), lineAt(defaultName), `import ${routerClass} from "vue-router"`, `Vue Router 4 has no default export; remove this import once nothing uses ${routerClass}`));
        } else if (named) {
          // `VueRouter, { ... }`: drop `VueRouter, `.
          const clauseText = clause!.text();
          const brace = clauseText.indexOf("{");
          add(clause!, replace(clause!, clauseText.slice(brace)));
        } else {
          removedImport = plan.edits.length;
          add(statement, remove(statement));
        }
      }
      for (const spec of namedChildren(named)) {
        if (!spec.is("import_specifier")) continue;
        const nameNode = spec.field("name")!;
        const imported = nameNode.text();
        const renamed = RENAMED_TYPES[imported];
        if (renamed) {
          add(nameNode, replace(nameNode, renamed));
          if (!spec.field("alias")) typeRenames.set(imported, renamed);
        } else if (REMOVED_EXPORTS.includes(imported)) {
          plan.manual.push(manual(spec, fileOf(spec), lineAt(spec), imported, "Vue Router 4 has no export of this name"));
        }
      }
    }
    // Type positions that name a renamed type, or the router class as a type (`router: VueRouter`).
    if (routerClass) typeRenames.set(routerClass, "Router");
    let needsRouterType = false;
    for (const type of typeIdentifiers(script)) {
      const next = typeRenames.get(type.text());
      if (!next) continue;
      add(type, replace(type, next));
      if (type.text() === routerClass) needsRouterType = true;
    }
    if (needsRouterType) {
      const routerType = `import type { Router } from "vue-router";`;
      if (removedImport !== null) {
        // The class's own import becomes the type's.
        const { node } = plan.edits[removedImport];
        plan.edits[removedImport] = { node, edit: replace(node, routerType) };
      } else {
        const first = script.children().find((s) => s.is("import_statement"));
        if (first) add(first, replace(first, `${routerType}\n${first.text()}`));
      }
    }
    for (const name of receivers) dropUnusedImport(script, name, add);
  }
  return plan;
}

/** `name` read as a value (not in an import, not as a type) in the script. */
export function valueUses(script: SgNode, name: string): SgNode[] {
  return script.findAll({ rule: { kind: "identifier" } }).filter((i) => i.text() === name && !i.ancestors().some((a) => a.is("import_statement")));
}

function typeIdentifiers(script: SgNode): SgNode[] {
  try {
    return script.findAll({ rule: { kind: "type_identifier" } });
  } catch {
    return [];
  }
}

/** Removes `name`'s import binding when nothing else in the script uses it. */
function dropUnusedImport(script: SgNode, name: string, add: (node: SgNode, edit: Edit) => void): void {
  if (valueUses(script, name).length) return;
  for (const statement of script.children().filter((s) => s.is("import_statement"))) {
    const clause = statement.children().find((c) => c.is("import_clause"));
    const parts = namedChildren(clause);
    const binding = parts.find((p) => p.is("identifier") && p.text() === name);
    if (!binding) continue;
    if (parts.length === 1) add(statement, remove(statement));
    else {
      const clauseText = clause!.text();
      add(clause!, replace(clause!, clauseText.slice(clauseText.indexOf("{"))));
    }
  }
}

/**
 * `import { START_LOCATION as START_LOCATION2 }` back to `START_LOCATION`,
 * for the aliases the migration added, where nothing else in the script
 * binds or reads the name.
 */
export function unaliasPlan(root: SgNode, aliases: readonly { name: string; local: string }[]): Plan {
  const plan = emptyPlan();
  for (const script of scriptRoots(root)) {
    const names = script.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }, { kind: "shorthand_property_identifier_pattern" }] } });
    for (const { name, local } of aliases) {
      const specifier = script
        .findAll({ rule: { kind: "import_specifier" } })
        .find((s) => s.field("name")?.text() === name && s.field("alias")?.text() === local);
      if (!specifier || names.some((n) => n.text() === name && !n.inside({ rule: { kind: "import_specifier" } }))) continue;
      plan.edits.push({ node: specifier, edit: replace(specifier, name) });
      for (const use of names) {
        if (use.text() !== local || use.inside({ rule: { kind: "import_specifier" } })) continue;
        plan.edits.push({ node: use, edit: replace(use, use.is("shorthand_property_identifier") ? `${local}: ${name}` : name) });
      }
    }
  }
  return plan;
}
