// What the rewrites leave for a person, with why and what to do.

import type { SgNode } from "codemod/ast-grep";
import { vuex as vuex3, fileOf, lineOf, scriptRoots } from "@codemod-models/vuex-3";

import { findKinds, VUEX_3_BUILD, VUEX_3_LOGGER } from "./migrate.ts";

export interface ManualStep {
  node: SgNode;
  file: string;
  line: number;
  /** The Vuex 3 API or code left. */
  api: string;
  /** Why it is left, and what to do. */
  reason: string;
}

const BUILDS = "Vuex 4's builds are vuex.esm-bundler.js, vuex.cjs.js, vuex.global(.prod).js and vuex.esm-browser(.prod).js";

function named(node: SgNode | null | undefined): SgNode[] {
  return node ? node.children().filter((c) => c.isNamed() && !c.is("comment")) : [];
}

/**
 * Every Vuex 3 use under `root` (a file's root) the rewrites leave: the
 * root `store` option, `Vue.use(Vuex)` inside an expression, logger
 * imports they can't read, store internals (`store._vm`), Vue 2 `$store`
 * type augmentations, and Vuex 3 build paths in strings.
 */
export function findManualSteps(root: SgNode): ManualStep[] {
  const v3 = vuex3({ checkVersion: false });
  const out: ManualStep[] = [];
  const step = (node: SgNode, api: string, reason: string) => out.push({ node, file: fileOf(node), line: lineOf(node), api, reason });
  const isVue = root.is("document") || root.getRoot().relativeFilename().endsWith(".vue");
  const programs = isVue ? scriptRoots(root) : [root];

  for (const install of v3.findInstalls(root)) {
    if (!install.statementNode) step(install.node, "Vue.use(Vuex)", "Vuex 4 has no plugin install; remove this call and install the store on the app with app.use(store)");
  }

  for (const program of programs) {
    for (const expr of program.findAll({ rule: { kind: "new_expression" } })) {
      if (v3.apiOf(expr.field("constructor"))?.name === "Store") continue;
      const options = named(expr.field("arguments"))[0];
      if (!options?.is("object")) continue;
      for (const prop of named(options)) {
        const key = prop.is("pair") ? prop.field("key")?.text() : prop.is("shorthand_property_identifier") ? prop.text() : null;
        if (key !== "store") continue;
        const value = prop.is("pair") ? prop.field("value") : prop;
        if (!v3.isStore(value)) continue;
        step(prop, `new ${expr.field("constructor")!.text()}({ store })`, "Vue 3 apps have no store option: install the store with app.use(store) on the app createApp() makes (the Vue 2 to 3 migration moves root options there)");
      }
    }

    for (const statement of program.findAll({ rule: { kind: "import_statement" } })) {
      const source = statement.field("source")?.text().slice(1, -1) ?? "";
      if (VUEX_3_LOGGER.test(source)) {
        const clause = named(statement).find((c) => c.is("import_clause"));
        if (named(clause).length !== 1 || !named(clause)[0].is("identifier")) {
          step(statement, `import from "${source}"`, "Vuex 4 has no vuex/dist/logger; import { createLogger } from \"vuex\"");
        }
      }
      if (source === "vuex/types/vue") step(statement, `import "${source}"`, "Vuex 4 has no vuex/types/vue; $store is typed by a ComponentCustomProperties declaration (the migration adds one to TypeScript projects)");
    }

    for (const module of findKinds(program, ["module"])) {
      const name = module.field("name")?.text().slice(1, -1);
      if (name !== "vue/types/vue" || !module.text().includes("$store")) continue;
      step(module, `declare module "vue/types/vue"`, "a Vue 2 augmentation of $store; Vuex 4 reads $store's type from Vue's ComponentCustomProperties, so declare it there (keep this one until the app moves to Vue 3)");
    }

    for (const member of program.findAll({ rule: { kind: "member_expression" } })) {
      const prop = member.field("property")?.text() ?? "";
      if (!prop.startsWith("_") || !v3.isStoreReceiver(member.field("object"))) continue;
      step(member, `store.${prop}`, "a Vuex internal; Vuex 4 changed them (state lives in store._state, there is no store._vm): use the public API (store.state, store.watch, store.getters)");
    }

    for (const string of findKinds(program, ["string", "template_string"])) {
      const text = string.text().slice(1, -1);
      if (!/vuex\/dist\//.test(text)) continue;
      const parent = string.parent();
      const isModule = parent?.is("import_statement") || parent?.is("export_statement") || (parent?.is("arguments") && /^(require|import)\b/.test(parent.parent()?.text() ?? ""));
      if (isModule && (VUEX_3_BUILD.test(text) || VUEX_3_LOGGER.test(text))) continue;
      step(string, text, `a path to a Vuex 3 build; ${BUILDS}: point it at one of them, or at "vuex" and let the bundler choose`);
    }
  }
  return out.sort((a, b) => a.line - b.line);
}

/** Vuex 3 builds named in an HTML page (`<script src=".../vuex.js">`, a CDN at vuex@3), as `file:line: reason` lines. */
export function findHtmlSteps(path: string, text: string): string[] {
  const out: string[] = [];
  text.split("\n").forEach((line, i) => {
    if (/vuex@[\^~]?3|vuex\/dist\/vuex(\.min)?\.js|vuex\.(min\.)?js/.test(line)) {
      out.push(`${path}:${i + 1}: <script src> of Vuex 3: ${BUILDS}; load vuex.global.prod.js from vuex@4 (and Vue 3's global build)`);
    }
  });
  return out;
}
