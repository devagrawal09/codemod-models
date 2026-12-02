// Rules for components' options: lifecycle hooks, data, emits, v-model,
// filters, async components, directives, watchers, render functions and
// instance members Vue 3 renamed.

import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertAfter, remove, replace } from "codemod/ast-edit";
import type { Component } from "@codemod-models/vue-2";

import { importFromVue, removeStatement, isIdentifierName, quote, requote, type Rule, type RuleContext, type Vue2 } from "./shared.ts";

const OPTION_KEYS = new Set([
  "data", "props", "computed", "methods", "watch", "beforeCreate", "created", "beforeMount", "mounted", "beforeUpdate",
  "updated", "activated", "deactivated", "beforeDestroy", "destroyed", "errorCaptured", "filters", "components", "mixins", "inject", "provide",
  "render", "template", "model",
]);

/**
 * Components, and objects of component options that aren't recognized as
 * components: a mixin's `export default { created() {} }` in a .js file.
 */
export function optionObjects(root: SgNode, m: Vue2): Component[] {
  const found = m.findComponents(root);
  if (m.isSfc(root)) return found;
  const seen = new Set(found.map((c) => c.node.id()));
  const program = root.getRoot().root();
  for (const object of program.findAll({ rule: { kind: "object" } })) {
    if (seen.has(object.id())) continue;
    const parent = object.parent();
    const exported = parent?.is("export_statement") || (parent?.is("variable_declarator") && parent.parent()?.parent()?.is("export_statement"));
    if (!exported) continue;
    const keys = object.children().filter((c) => c.is("pair") || c.is("method_definition")).map((c) => (c.field("key") ?? c.field("name"))?.text() ?? "");
    if (keys.filter((k) => OPTION_KEYS.has(k)).length === 0) continue;
    found.push({ node: object, kind: "inline", name: null, nameNode: null, wrapperNode: null });
  }
  return found;
}

const HOOKS: Record<string, string> = { beforeDestroy: "beforeUnmount", destroyed: "unmounted" };

export const hooksRule: Rule = {
  name: "lifecycle hooks",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    return optionObjects(root, m).flatMap((c) =>
      m.findLifecycleHooks(c).flatMap((hook) => (HOOKS[hook.name] ? m.renameOption(m.optionOf(c, hook.name)!, HOOKS[hook.name]) : [])),
    );
  },
};

export const dataRule: Rule = {
  name: "data as a function",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      const option = m.optionOf(c, "data");
      if (option?.valueNode?.is("object")) edits.push(...m.replaceOption(option, code(`data() {\n  return ${option.valueNode.text()};\n}`)));
    }
    return edits;
  },
};

/** Events a component emits with a string name, in order, without repeats. */
function emittedEvents(m: Vue2, c: Component): string[] {
  const events: string[] = [];
  for (const call of m.findEmitCalls(c)) if (call.event && !events.includes(call.event)) events.push(call.event);
  return events;
}

export const emitsRule: Rule = {
  name: "emits",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      if (c.kind === "root" || m.optionOf(c, "emits")) continue;
      const events = emittedEvents(m, c);
      if (!events.length) continue;
      if (m.findEmitCalls(c).some((e) => !e.event)) ctx.manual(c.node, "emits", "the component emits an event whose name isn't a string; add it to emits");
      const anchor = ["props", "components", "name"].find((name) => m.optionOf(c, name));
      edits.push(...m.addOption(c, `emits: [${events.map(quote).join(", ")}]`, anchor ? { after: anchor } : {}));
    }
    return edits;
  },
};

/** A .vue file's component whose v-model Vue 3 reads differently: a `value` prop and `input` event, or a `model` option. */
export function movedModelOf(root: SgNode, m: Vue2): { component: Component; prop: string; event: string } | null {
  if (!m.isSfc(root)) return null;
  const component = m.findComponents(root).find((c) => c.kind === "sfc");
  if (!component) return null;
  const { prop, event } = m.modelOf(component);
  if (!m.findProps(component).some((p) => p.name === prop)) return null;
  if (!m.findEmitCalls(component).some((e) => e.event === event)) return null;
  return { component, prop, event };
}

/** The component's side of v-model: its prop becomes `modelValue` and its event `update:modelValue`. */
export const modelRule: Rule = {
  name: "v-model (component)",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const moved = movedModelOf(root, m);
    if (!moved) return [];
    const { component, prop, event } = moved;
    if (m.findData(component).some((d) => d.name === "modelValue") || m.findProps(component).some((p) => p.name === "modelValue")) {
      ctx.manual(component.node, "v-model", "the component already has a modelValue; move its v-model to modelValue by hand");
      return [];
    }
    const edits: Edit[] = [];
    const propRecord = m.findProps(component).find((p) => p.name === prop)!;
    const nameNode = propRecord.nameNode;
    edits.push(...m.lift(nameNode, [nameNode.replace(nameNode.is("string") ? requote(nameNode, "modelValue") : "modelValue")]));
    for (const emit of m.findEmitCalls(component)) {
      if (emit.event === event && emit.eventNode) edits.push(...m.lift(emit.eventNode, [emit.eventNode.replace(requote(emit.eventNode, "update:modelValue"))]));
    }
    const option = m.optionOf(component, "model");
    if (option) edits.push(...m.removeOption(option));
    // this.value in the script.
    for (const member of component.node.findAll({ rule: { kind: "member_expression" } })) {
      if (member.field("object")?.is("this") && member.field("property")?.text() === prop) {
        const property = member.field("property")!;
        edits.push(...m.lift(property, [property.replace("modelValue")]));
      }
    }
    // `value` in the template, where no v-for or slot names its own.
    const shadowed = m.findDirectives(root).some((d) => (d.name === "for" || d.name === "slot") && new RegExp(`\\b${prop}\\b`).test(d.value?.split(/\s+(?:in|of)\s+/)[0] ?? ""));
    const template: Edit[] = [];
    if (shadowed) ctx.manual(component.node, "v-model", `a v-for or slot in the template names its own \`${prop}\`; rename the prop's uses to modelValue by hand`);
    else {
      for (const item of [...m.findDirectives(root), ...m.findInterpolations(root)]) {
        for (const id of item.node?.findAll({ rule: { kind: "identifier", regex: `^${prop}$` } }) ?? []) {
          const parent = id.parent();
          if (parent?.is("member_expression") && parent.field("property")?.id() === id.id()) continue;
          template.push(...m.lift(id, [id.replace("modelValue")]));
        }
      }
    }
    return [...edits, ...template];
  },
};

export const filtersRule: Rule = {
  name: "filters option",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      const filters = m.optionOf(c, "filters");
      if (!filters) continue;
      const methods = m.optionOf(c, "methods");
      if (!methods) {
        edits.push(...m.renameOption(filters, "methods"));
        continue;
      }
      const taken = new Set(m.findMethods(c).map((x) => x.name));
      const members = m.findMembers(c, "filters");
      const clash = members.find((f) => taken.has(f.name));
      if (clash) {
        ctx.manual(filters.node, "filters", `the filter \`${clash.name}\` has the name of a method; Vue 3 has no filters, so rename one and move the filter into methods`);
        continue;
      }
      const last = m.findMethods(c).at(-1)?.node;
      if (!last || !methods.valueNode?.is("object")) {
        ctx.manual(filters.node, "filters", "Vue 3 has no filters; move these into methods");
        continue;
      }
      edits.push(...m.lift(last, members.map((f) => insertAfter(last, code(f.node.text())))));
      edits.push(...m.removeOption(filters));
    }
    return edits;
  },
};

export const asyncComponentsRule: Rule = {
  name: "async components",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      for (const local of m.findLocalComponents(c)) {
        if (!local.async || !local.valueNode) continue;
        const { name, edit } = importFromVue(local.valueNode, "defineAsyncComponent");
        edits.push(...m.lift(local.valueNode, [edit, replace(local.valueNode, code(`${name}($LOADER)`, { LOADER: local.valueNode }))]));
      }
    }
    return edits;
  },
};

const DIRECTIVE_HOOKS: Record<string, string> = { bind: "beforeMount", inserted: "mounted", componentUpdated: "updated", unbind: "unmounted" };

export const directiveHooksRule: Rule = {
  name: "directive hooks",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    const definitions = m.findDirectiveDefinitions(root);
    for (const d of [...definitions, ...exportedDirectives(root, m, definitions)]) {
      const names = d.hooks.map((h) => h.name);
      for (const hook of d.hooks) {
        if (hook.name === "update") {
          if (names.includes("componentUpdated")) ctx.manual(hook.node, "directive update hook", "Vue 3 removed `update`; merge it into `updated`");
          else edits.push(...m.renameOption({ node: hook.node, name: hook.name, valueNode: null }, "updated"));
          continue;
        }
        const to = DIRECTIVE_HOOKS[hook.name];
        if (to) edits.push(...m.renameOption({ node: hook.node, name: hook.name, valueNode: null }, to));
      }
    }
    return edits;
  },
};

const VUE_2_ONLY_HOOKS = new Set(["bind", "inserted", "componentUpdated", "unbind"]);

/**
 * A directive in a file of its own (`export default { bind, inserted }`):
 * no Vue.directive call names it, so it is told by its keys. Every key must
 * be a Vue 2 directive hook and one must be a hook only directives have.
 */
function exportedDirectives(root: SgNode, m: Vue2, known: { node: SgNode }[]): { node: SgNode; hooks: { name: string; node: SgNode }[] }[] {
  if (m.isSfc(root)) return [];
  const seen = new Set(known.map((d) => d.node.id()));
  const found: { node: SgNode; hooks: { name: string; node: SgNode }[] }[] = [];
  for (const object of root.getRoot().root().findAll({ rule: { kind: "object" } })) {
    if (seen.has(object.id())) continue;
    const parent = object.parent();
    const exported = parent?.is("export_statement") || (parent?.is("variable_declarator") && parent.parent()?.parent()?.is("export_statement"));
    if (!exported) continue;
    const entries = object.children().filter((c) => c.isNamed() && !c.is("comment"));
    const hooks = entries.map((e) => ({ name: (e.field("key") ?? e.field("name"))?.text() ?? "", node: e }));
    if (!hooks.length || hooks.some((h) => !(h.name in DIRECTIVE_HOOKS) && h.name !== "update")) continue;
    if (!hooks.some((h) => VUE_2_ONLY_HOOKS.has(h.name))) continue;
    found.push({ node: object, hooks });
  }
  return found;
}

/** Watchers of arrays: Vue 2 fired on mutation (push, splice), Vue 3 only on replacement unless deep. */
export const arrayWatchersRule: Rule = {
  name: "array watchers",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      const arrays = new Set(m.findData(c).filter((d) => d.valueNode?.is("array")).map((d) => d.name));
      for (const w of m.findWatchers(c)) {
        if (!arrays.has(w.source) || w.deep || !w.node.is("pair") && !w.node.is("method_definition")) continue;
        const handler = w.handlerNode;
        if (!handler) continue;
        if (handler.is("object")) {
          const last = handler.children().filter((x) => x.isNamed() && !x.is("comment")).at(-1);
          if (last) edits.push(...m.lift(last, [insertAfter(last, code("deep: true"))]));
        } else if (w.node.is("method_definition")) {
          const params = w.node.field("parameters")?.text() ?? "()";
          const body = w.node.field("body")?.text() ?? "{}";
          edits.push(...m.lift(w.node, [w.node.replace(`${w.node.field("name")!.text()}: {\n  handler${params} ${body},\n  deep: true,\n}`)]));
        } else {
          edits.push(...m.lift(handler, [handler.replace(`{ handler: ${handler.text()}, deep: true }`)]));
        }
      }
    }
    return edits;
  },
};

/** `this.$listeners` (merged into `$attrs`) and `this.$scopedSlots` (now `$slots`) in scripts. */
export const instanceMembersRule: Rule = {
  name: "$listeners and $scopedSlots",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      for (const use of m.findInstanceUses(c)) {
        const property = use.node.field("property");
        if (!property) continue;
        if (use.name === "$scopedSlots") edits.push(...m.lift(property, [property.replace("$slots")]));
        if (use.name === "$listeners") edits.push(...m.lift(property, [property.replace("$attrs")]));
      }
    }
    return edits;
  },
};

const VNODE_KEYS = new Set(["class", "style", "key", "ref", "attrs", "props", "domProps", "on"]);

/** `render(h) { return h(...) }`: Vue 3's `h` is an import, and vnode data is flat. */
export const renderRule: Rule = {
  name: "render functions",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    for (const c of optionObjects(root, m)) {
      const render = m.renderOf(c);
      if (!render?.hNode) continue;
      if (m.optionOf(c, "functional")) continue;
      const fn = render.node;
      const params = fn.field("parameters") ?? fn.field("parameter");
      const list = params?.is("formal_parameters") ? params.children().filter((x) => x.isNamed() && !x.is("comment")) : params ? [params] : [];
      if (list.length !== 1) continue;
      const { name, edit } = importFromVue(fn, "h", (id) => id.id() === render.hNode!.id() || render.calls.some((c) => c.field("function")!.id() === id.id()));
      const local = render.hNode.text();
      const parts: (Edit | null)[] = [edit];
      parts.push(params!.is("formal_parameters") ? params!.replace("()") : params!.replace("()"));
      for (const call of render.calls) {
        if (local !== name) parts.push(call.field("function")!.replace(name));
        const data = call.field("arguments")!.children().filter((x) => x.isNamed() && !x.is("comment"))[1];
        if (!data?.is("object")) continue;
        const entries = data.children().filter((x) => x.isNamed() && !x.is("comment"));
        const keys = entries.map((e) => (e.field("key") ?? e.field("name"))?.text() ?? "");
        if (!entries.every((e) => e.is("pair")) || keys.some((k) => !VNODE_KEYS.has(k))) {
          if (keys.some((k) => k === "nativeOn" || k === "scopedSlots" || k === "slot" || k === "directives")) {
            ctx.manual(call, "render function data", "Vue 3's vnode data is flat and has no nativeOn, scopedSlots or directives; pass slots as the children object");
          }
          continue;
        }
        const flat: string[] = [];
        let ok = true;
        for (const entry of entries) {
          const key = (entry.field("key") ?? entry.field("name"))!.text();
          const value = entry.field("value")!;
          if (key === "attrs" || key === "props" || key === "domProps") {
            if (!value.is("object")) {
              flat.push(`...${value.text()}`);
              continue;
            }
            flat.push(...value.children().filter((x) => x.isNamed() && !x.is("comment")).map((x) => x.text()));
          } else if (key === "on") {
            if (!value.is("object")) {
              ok = false;
              break;
            }
            for (const handler of value.children().filter((x) => x.isNamed() && !x.is("comment"))) {
              const event = (handler.field("key") ?? handler.field("name"))?.text().replace(/^['"]|['"]$/g, "");
              if (!handler.is("pair") || !event) {
                ok = false;
                break;
              }
              const prop = `on${event.split(/[-:]/).map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join("")}`;
              flat.push(`${isIdentifierName(prop) ? prop : quote(prop)}: ${handler.field("value")!.text()}`);
            }
          } else flat.push(entry.text());
        }
        if (ok) parts.push(data.replace(`{ ${flat.join(", ")} }`));
        else ctx.manual(call, "render function data", "flatten this vnode data for Vue 3: on: { click } becomes onClick");
      }
      edits.push(...m.lift(fn, parts.filter((p): p is Edit => !!p)));
    }
    return edits;
  },
};

/** The default `Vue` import, once nothing uses it. */
export const importsRule: Rule = {
  name: "Vue import",
  files: "all",
  run(root, ctx) {
    const { m } = ctx;
    const edits: Edit[] = [];
    const programs = m.isSfc(root) ? [m.sfcOf(root).script?.node, m.sfcOf(root).scriptSetup?.node].filter((n): n is SgNode => !!n) : [root.getRoot().root()];
    for (const program of programs) {
      for (const statement of program.children()) {
        if (!statement.is("import_statement") || statement.field("source")?.text().slice(1, -1) !== "vue") continue;
        const clause = statement.children().find((c) => c.is("import_clause"));
        const local = clause?.children().find((c) => c.is("identifier"));
        if (!local) continue;
        const name = local.text();
        const ids = program.findAll({ rule: { kind: "identifier" } });
        try {
          ids.push(...program.findAll({ rule: { kind: "type_identifier" } }));
        } catch {
          // JavaScript has no type identifiers
        }
        const used = ids.some((id) => id.text() === name && id.id() !== local.id());
        if (used) {
          ctx.manual(local, "import Vue", "Vue 3 has no default export; this file still uses Vue");
          continue;
        }
        const named = clause!.children().find((c) => c.is("named_imports"));
        if (named) edits.push(...m.lift(statement, [statement.replace(`import ${named.text()} from ${statement.field("source")!.text()};`)]));
        else edits.push(...m.lift(statement, [removeStatement(statement)]));
      }
    }
    return edits;
  },
};

export { remove };
