import type { SgNode } from "codemod/ast-grep";

import { declarationOf, named, unwrap } from "./syntax.ts";

/** Modules a Vuex 3 project imports Vuex from: the package, and its dist builds. */
export const VUEX_MODULES = /^vuex(\/dist\/vuex(\.esm|\.common|\.min|\.esm\.browser(\.min)?)?(\.m?js)?)?$/;
/** The logger plugin's module (its default export is `createLogger`). */
export const LOGGER_MODULE = /^vuex\/dist\/logger(\.js)?$/;

/** Vuex 3's exports. */
export const VUEX_EXPORTS = [
  "Store",
  "install",
  "version",
  "mapState",
  "mapGetters",
  "mapMutations",
  "mapActions",
  "createNamespacedHelpers",
  "createLogger",
];

export interface ApiRef {
  /** The export: `Store`, `mapState`..., or `Vuex` for the whole module (a default, namespace or `require()` binding). */
  name: string;
  /** The module it is imported from. */
  source: string;
  /** The import specifier or `require()` declarator. */
  importNode: SgNode;
}

/**
 * The Vuex export an expression refers to, through its import binding:
 * `Store` for `Vuex.Store`, `Store` or an alias of it, `Vuex` for the
 * default or namespace import itself. Null for anything else.
 */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  const n = unwrap(node);
  if (!n) return null;
  if (n.is("identifier") || n.is("shorthand_property_identifier")) {
    const decl = declarationOf(n);
    if (decl?.kind !== "import") return null;
    const { source, imported } = decl.ref;
    if (LOGGER_MODULE.test(source)) return imported === "default" || imported === "*" ? { name: "createLogger", source, importNode: decl.node } : null;
    if (!VUEX_MODULES.test(source)) return null;
    if (imported === "default" || imported === "*") return { name: "Vuex", source, importNode: decl.node };
    return VUEX_EXPORTS.includes(imported) ? { name: imported, source, importNode: decl.node } : null;
  }
  if (n.is("member_expression")) {
    const base = apiOf(n.field("object"));
    const prop = n.field("property")?.text();
    if (base?.name === "Vuex" && prop && VUEX_EXPORTS.includes(prop)) return { ...base, name: prop };
    return null;
  }
  if (n.is("call_expression") && n.field("function")?.text() === "require") {
    return null;
  }
  return null;
}

/** Whether `program` imports anything from Vuex. */
export function importsVuex(program: SgNode): boolean {
  return named(program).some((s) => {
    const text = s.is("import_statement") ? s.field("source")?.text() ?? "" : s.text();
    return /["']vuex(\/dist\/[^"']*)?["']/.test(text);
  });
}
