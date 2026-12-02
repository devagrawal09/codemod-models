import type { SgNode } from "codemod/ast-grep";

import { declarationOf, unwrap } from "./syntax.ts";

/** Modules Vuex 4 is imported from: the package, and its builds. */
export const VUEX_MODULES = /^vuex(\/dist\/vuex\.(esm-bundler|esm-browser(\.prod)?|cjs|global(\.prod)?)(\.m?js)?)?$/;

/** Vuex 4's exports. */
export const VUEX_EXPORTS = [
  "Store",
  "createStore",
  "useStore",
  "storeKey",
  "version",
  "mapState",
  "mapGetters",
  "mapMutations",
  "mapActions",
  "createNamespacedHelpers",
  "createLogger",
];

export interface ApiRef {
  /** The export: `createStore`, `useStore`, `mapState`..., or `Vuex` for the whole module (a default, namespace or `require()` binding). */
  name: string;
  /** The module it is imported from. */
  source: string;
  /** The import specifier or `require()` declarator. */
  importNode: SgNode;
}

/**
 * The Vuex export an expression refers to, through its import binding:
 * `createStore` for `createStore` or an alias of it, `Store` for
 * `Vuex.Store`, `Vuex` for the default or namespace import itself. Null for
 * anything else.
 */
export function apiOf(node: SgNode | null | undefined): ApiRef | null {
  const n = unwrap(node);
  if (!n) return null;
  if (n.is("identifier") || n.is("shorthand_property_identifier")) {
    const decl = declarationOf(n);
    if (decl?.kind !== "import") return null;
    const { source, imported } = decl.ref;
    if (!VUEX_MODULES.test(source)) return null;
    if (imported === "default" || imported === "*") return { name: "Vuex", source, importNode: decl.node };
    return VUEX_EXPORTS.includes(imported) ? { name: imported, source, importNode: decl.node } : null;
  }
  if (n.is("member_expression")) {
    const base = apiOf(n.field("object"));
    const prop = n.field("property")?.text();
    if (base?.name === "Vuex" && prop && VUEX_EXPORTS.includes(prop)) return { ...base, name: prop };
  }
  return null;
}
