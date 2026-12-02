// Vue 2 → 3 for .vue, .js and .ts files. Each rule runs on the text the rule
// before it left (parsed again), so rules never fight over one node; the
// result goes back to the file as one edit.

import { parse, type Edit, type SgNode } from "codemod/ast-grep";

import { arrayWatchersRule, asyncComponentsRule, dataRule, directiveHooksRule, emitsRule, filtersRule, hooksRule, importsRule, instanceMembersRule, modelRule, movedModelOf, renderRule } from "./script.ts";
import { createAppRule, globalApiRule, instanceSetRule } from "./app.ts";
import { bindOrderRule, hookEventsRule, ifForRule, isRule, keyCodesRule, listenersRule, nativeRule, parentModelRule, slotsRule, syncRule, templateFiltersRule, templateKeyRule, transitionsRule } from "./template.ts";
import { findManualSteps } from "./manual.ts";
import { languageOf, lineOf, model, type ManualStep, type MigrateOptions, type MovedModel, type Rule } from "./shared.ts";

export type { ManualStep, MigrateOptions, MovedModel, Rule } from "./shared.ts";
export { findManualSteps };

/** Every rule, in the order they run. */
export const RULES: Rule[] = [
  createAppRule,
  globalApiRule,
  instanceSetRule,
  templateFiltersRule,
  filtersRule,
  modelRule,
  parentModelRule,
  syncRule,
  hooksRule,
  dataRule,
  instanceMembersRule,
  listenersRule,
  asyncComponentsRule,
  directiveHooksRule,
  arrayWatchersRule,
  renderRule,
  emitsRule,
  nativeRule,
  keyCodesRule,
  hookEventsRule,
  isRule,
  transitionsRule,
  slotsRule,
  ifForRule,
  templateKeyRule,
  bindOrderRule,
  importsRule,
];

export interface Migrated {
  text: string;
  /** Steps left for a person (from the rules; see also findManualSteps). */
  manual: ManualStep[];
  /** Rules that changed the text, by name. */
  applied: string[];
}

/** Runs `rules` (every rule by default) over a file's text. A rule that throws is skipped and reported as a manual step. */
export function migrateText(path: string, text: string, options: MigrateOptions = {}, rules: readonly Rule[] = RULES): Migrated {
  const m = model();
  const lang = languageOf(path);
  const manual: ManualStep[] = [];
  const applied: string[] = [];
  let current = text;
  for (const rule of rules) {
    if (rule.files === "vue" && !path.endsWith(".vue")) continue;
    const root = parse(lang, current).root();
    const ctx = {
      path,
      m,
      options,
      manual: (where: SgNode | number, api: string, reason: string) =>
        manual.push({ path, line: typeof where === "number" ? where : lineOf(m, where), api, reason }),
    };
    try {
      const edits = rule.run(root, ctx);
      if (!edits.length) continue;
      const next = root.commitEdits(m.combineEdits(root, edits));
      if (next !== current) {
        current = next;
        applied.push(rule.name);
      }
    } catch (error) {
      manual.push({ path, line: 0, api: rule.name, reason: `the migration could not apply this rule here (${String((error as Error)?.message ?? error)})` });
    }
  }
  return { text: current, manual, applied };
}

/** Edits that migrate `root`'s file (a .vue file parsed as html, or a script), and what is left for a person. */
export function migrateFile(root: SgNode, options: MigrateOptions = {}): { edits: Edit[]; manual: ManualStep[]; applied: string[] } {
  const top = root.getRoot().root();
  const path = top.getRoot().relativeFilename();
  const text = top.getRoot().source();
  const result = migrateText(path, text, options);
  const manual = [...findManualSteps(top, path), ...result.manual];
  if (result.text === text) return { edits: [], manual, applied: [] };
  let start = 0;
  while (start < text.length && text[start] === result.text[start]) start++;
  let endOld = text.length;
  let endNew = result.text.length;
  while (endOld > start && endNew > start && text[endOld - 1] === result.text[endNew - 1]) {
    endOld--;
    endNew--;
  }
  const edits = model().templateEdits(top, [{ start, end: endOld, text: result.text.slice(start, endNew) }]);
  return { edits, manual, applied: result.applied };
}

/** For a .vue file whose component's v-model moves to `modelValue`: its old prop and event. */
export function movedModel(root: SgNode): MovedModel | null {
  const moved = movedModelOf(root, model());
  return moved ? { prop: moved.prop, event: moved.event } : null;
}
