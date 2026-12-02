import { parse, type SgNode } from "codemod/ast-grep";
import { rewriteEdits, scriptRoots } from "@codemod-models/vue-router-3";
import type { CommitChange } from "codemod/workflow";

import { callsPlan } from "./calls.ts";
import { importsPlan, unaliasPlan, valueUses } from "./imports.ts";
import { recordsPlan } from "./records.ts";
import { installReceivers, routersPlan } from "./routers.ts";
import { describe, importedAliases, importingOnce, isVue, mergePlans, planEdits, type ManualStep, type MigrateOptions, type Plan } from "./shared.ts";
import { templatesPlan } from "./templates.ts";

export { migratePath } from "./records.ts";
export { REMOVED_EXPORTS, RENAMED_TYPES } from "./imports.ts";
export { describe, type ManualStep, type MigrateOptions } from "./shared.ts";

/** `new VueRouter({ mode, base, ... })` to `createRouter({ history, ... })`, `Vue.use(VueRouter)` removed, `fallback`, `scrollBehavior` positions and `stringifyQuery`. */
export function migrateRouters(root: SgNode): CommitChange[] {
  return importingOnce(() => planEdits(root, routersPlan(root)));
}

/** Catch-all `*` paths and unnamed params, `caseSensitive`, `pathToRegexpOptions`. */
export function migrateRouteRecords(root: SgNode): CommitChange[] {
  return importingOnce(() => planEdits(root, recordsPlan(root)));
}

/** `onReady`, `addRoutes`, `match`, `getMatchedComponents`, `resolve()`'s result, push/replace callbacks, `currentRoute`, the router class's statics. */
export function migrateRouterApis(root: SgNode): CommitChange[] {
  return importingOnce(() => planEdits(root, callsPlan(root)));
}

/** `<router-link>` (tag, event, exact, exact-path, append, scoped slots) and `<router-view>` (transition, keep-alive, content). */
export function migrateTemplates(root: SgNode, options: MigrateOptions = {}): CommitChange[] {
  return planEdits(root, templatesPlan(root, options));
}

/**
 * The default import of the router class, type names, `vue-router/composables`.
 * Run it after the other helpers have committed (it reads what's left).
 */
export function migrateImports(root: SgNode, receivers: readonly string[] = []): CommitChange[] {
  return planEdits(root, importsPlan(root, receivers));
}

/**
 * Every migrate helper's edits for `root`'s file, made in stages on its text
 * (scripts and template expressions, then template elements, then imports)
 * and returned as one set of edits to commit, with what is left for a
 * person. Call it once per file: the import edits it makes are remembered
 * for the file, so a second call (or a migrate helper called before it)
 * picks other names.
 */
export function migrate(root: SgNode, options: MigrateOptions = {}): { changes: CommitChange[]; leftForYou: ManualStep[] } {
  return importingOnce(() => migrateOnce(root, options));
}

function migrateOnce(root: SgNode, options: MigrateOptions): { changes: CommitChange[]; leftForYou: ManualStep[] } {
  const receivers = installReceivers(root);
  const vue = isVue(root);
  const original = root.getRoot().source();
  const scripts = mergePlans([routersPlan(root), recordsPlan(root), callsPlan(root)]);
  let text = commit(root, scripts);
  const templates = templatesPlan(root, options).manual;
  if (vue) {
    const staged = parse("html", text).root();
    text = commit(staged, templatesPlan(staged, options));
  }
  const last = parse(languageOf(root), text).root();
  const lastScripts = scriptRoots(last);
  const stillUsed = (name: string) => lastScripts.some((script) => valueUses(script, name).length > 0);
  text = commit(last, importsPlan(last, receivers));
  const aliases = importedAliases();
  if (aliases.length) {
    const named = parse(languageOf(root), text).root();
    text = commit(named, unaliasPlan(named, aliases));
  }
  // Listed on the original file, so the lines are the ones a person sees.
  const manual = [...scripts.manual, ...templates, ...importsPlan(root, receivers, stillUsed).manual];
  // Removed statements can leave blank lines on both sides.
  if (!/\n[ \t]*\n[ \t]*\n/.test(original)) text = text.replace(/\n([ \t]*\n){2,}/g, "\n\n");
  return {
    changes: text === original ? [] : rewriteEdits(root, text),
    leftForYou: manual.sort((a, b) => a.line - b.line),
  };
}

/** `migrate(root).changes`: every helper's edits for the file. */
export function migrateFile(root: SgNode, options: MigrateOptions = {}): CommitChange[] {
  return migrate(root, options).changes;
}

/** `migrate(root).leftForYou`: what the migration leaves for a person in the file, in line order. */
export function findManualSteps(root: SgNode, options: MigrateOptions = {}): ManualStep[] {
  return migrate(root, options).leftForYou;
}

function commit(root: SgNode, plan: Plan): string {
  const edits = planEdits(root, plan);
  return edits.length ? root.commitEdits(edits as never) : root.getRoot().source();
}

function languageOf(root: SgNode): string {
  if (isVue(root)) return "html";
  const file = root.getRoot().filename();
  if (file.endsWith(".tsx")) return "tsx";
  if (/\.[mc]?ts$/.test(file)) return "typescript";
  return "javascript";
}
