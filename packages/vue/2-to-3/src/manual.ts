// What the migration leaves for a person, read from the Vue 2 code before
// it is rewritten.

import type { SgNode } from "codemod/ast-grep";

import { optionObjects } from "./script.ts";
import { lineOf, model, type ManualStep } from "./shared.ts";

const INSTANCE: Record<string, string> = {
  $on: "Vue 3 instances have no $on; use an emitter such as mitt, or a prop or emit",
  $off: "Vue 3 instances have no $off; use an emitter such as mitt",
  $once: "Vue 3 instances have no $once; use an emitter such as mitt (a hook:x listener becomes onX in setup or @vue:x)",
  $children: "Vue 3 has no $children; use template refs",
  $destroy: "Vue 3 has no $destroy; unmount the app or render conditionally",
};

/** Steps Vue 3 needs that the migration can't take, in `root`'s file. */
export function findManualSteps(root: SgNode, path = root.getRoot().relativeFilename()): ManualStep[] {
  const m = model();
  const steps: ManualStep[] = [];
  const add = (line: number, api: string, reason: string) => steps.push({ path, line, api, reason });
  for (const c of optionObjects(root, m)) {
    for (const use of m.findInstanceUses(c)) {
      if (INSTANCE[use.name]) add(lineOf(m, use.node), use.name, INSTANCE[use.name]);
      if (use.name === "$slots") {
        const parent = use.node.parent();
        const called = parent?.is("member_expression") && parent.parent()?.is("call_expression");
        if (!called) add(lineOf(m, use.node), "$slots", "Vue 3's $slots are functions; call them (this.$slots.default?.()) where the code reads vnodes");
      }
    }
    if (m.isFunctional(c)) add(lineOf(m, c.node), "functional", "Vue 3 functional components are plain functions (props, { slots, emit, attrs }); rewrite this one or drop functional");
    if (m.optionOf(c, "propsData")) add(lineOf(m, c.node), "propsData", "pass root props as createApp's second argument");
  }
  if (m.isSfc(root)) {
    const sfc = m.sfcOf(root);
    if (sfc.template?.attrs.functional !== undefined) add(1, "<template functional>", "Vue 3 has no functional templates; remove functional and read props, attrs and listeners as usual");
    for (const el of m.findElements(root)) {
      if (m.attributeOf(el, "inline-template")) add(el.line, "inline-template", "Vue 3 has no inline-template; move the template into the component or a slot");
    }
    for (const d of m.findDirectives(root, "model")) {
      if (d.arg) continue;
      if (!m.isNativeTag(d.element.tag) && d.modifiers.length) add(d.element.line, `v-model.${d.modifiers.join(".")}`, "on a component, Vue 3 passes v-model modifiers as modelModifiers; check the component reads them");
    }
  }
  return steps;
}
