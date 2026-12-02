// Rules for templates: filters, v-model and .sync on components, slots,
// .native, key codes, v-if with v-for, keys on <template v-for>, v-bind
// order, `is`, transitions and @hook: events.

import type { Edit, SgNode } from "codemod/ast-grep";
import type { Directive, Element, Splice } from "@codemod-models/vue-2";

import { isIdentifierName, type Rule, type RuleContext, type Vue2 } from "./shared.ts";

function textOf(m: Vue2, root: SgNode): string {
  return m.sfcOf(root).text;
}

/** Splices as edits, checking they don't overlap. */
function splices(m: Vue2, root: SgNode, list: Splice[]): Edit[] {
  return list.length ? m.templateEdits(root, list) : [];
}

function renameSplice(attr: { nameStart: number; nameEnd: number }, name: string): Splice {
  return { start: attr.nameStart, end: attr.nameEnd, text: name };
}

/** The filters a .vue file's component declares (local; any other is global, in `$filters`). */
function localFilters(m: Vue2, root: SgNode): Set<string> {
  const component = m.findComponents(root).find((c) => c.kind === "sfc");
  return new Set(component ? m.findMembers(component, "filters").map((f) => f.name) : []);
}

export const templateFiltersRule: Rule = {
  name: "filters in templates",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const local = localFilters(m, root);
    const out: Edit[] = [];
    const rewrite = (node: SgNode): string => {
      if (node.is("binary_expression") && node.field("operator")?.text() === "|") {
        const right = node.field("right")!;
        const call = right.is("call_expression") ? right : null;
        const name = (call ? call.field("function")! : right).text();
        const args = call ? call.field("arguments")!.children().filter((c) => c.isNamed() && !c.is("comment")).map((a) => a.text()) : [];
        const callee = local.has(name) ? name : `$filters.${name}`;
        return `${callee}(${[rewrite(node.field("left")!), ...args].join(", ")})`;
      }
      return node.text();
    };
    const items: (Directive | ReturnType<Vue2["findInterpolations"]>[number])[] = [
      ...m.findInterpolations(root),
      ...m.findDirectives(root, "bind"),
    ];
    for (const item of items) {
      const node = item.node;
      if (!node?.is("binary_expression") || node.field("operator")?.text() !== "|") continue;
      out.push(...m.replaceValue(item, rewrite(node)));
    }
    return out.length ? m.combineEdits(root, out) : [];
  },
};

/** Parents of components whose v-model moved: `:value` and `@input` follow it to `modelValue`. */
export const parentModelRule: Rule = {
  name: "v-model (parents)",
  files: "vue",
  run(root, ctx) {
    const { m, options, path } = ctx;
    const models = options.models ?? {};
    if (!Object.keys(models).length) return [];
    const component = m.findComponents(root).find((c) => c.kind === "sfc");
    if (!component) return [];
    const byTag = new Map<string, { prop: string; event: string }>();
    for (const local of m.findLocalComponents(component)) {
      if (!local.source) continue;
      const file = resolve(path, local.source);
      const moved = file && (models[file] ?? models[`${file}.vue`]);
      if (!moved) continue;
      byTag.set(local.name, moved);
      byTag.set(kebab(local.name), moved);
    }
    if (!byTag.size) return [];
    const list: Splice[] = [];
    for (const d of m.findDirectives(root)) {
      const moved = byTag.get(d.element.tag);
      if (!moved || !d.arg) continue;
      if (d.name === "bind" && (d.arg === moved.prop || d.arg === kebab(moved.prop)) && !d.modifiers.includes("sync")) {
        list.push(renameSplice(d.attr, d.attr.name.startsWith(":") ? ":modelValue" : "v-bind:modelValue"));
      } else if (d.name === "on" && d.arg === moved.event) {
        list.push(renameSplice(d.attr, `${d.attr.name.startsWith("@") ? "@" : "v-on:"}update:modelValue${d.modifiers.map((x) => `.${x}`).join("")}`));
      }
    }
    return splices(m, root, list);
  },
};

function kebab(name: string): string {
  return name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();
}

/** A local import's file relative to the target: `./Card.vue` from `src/App.vue`, `@/` as `src/`. */
export function resolve(from: string, source: string): string | null {
  let path: string;
  if (source.startsWith("@/")) path = `src/${source.slice(2)}`;
  else if (source.startsWith(".")) {
    const parts = from.split("/").slice(0, -1);
    for (const segment of source.split("/")) {
      if (segment === "." || segment === "") continue;
      if (segment === "..") parts.pop();
      else parts.push(segment);
    }
    path = parts.join("/");
  } else return null;
  return path;
}

export const syncRule: Rule = {
  name: ".sync",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    for (const b of m.findTwoWayBindings(root)) {
      if (b.kind !== "sync") continue;
      if (!b.prop || b.directive.dynamicArg) {
        ctx.manual(b.element.line, "v-bind.sync", "bind each prop with v-model:prop in Vue 3");
        continue;
      }
      const rest = b.directive.modifiers.filter((x) => x !== "sync");
      if (rest.length) {
        ctx.manual(b.element.line, ".sync", `.sync with .${rest.join(".")} has no v-model equivalent`);
        continue;
      }
      list.push(renameSplice(b.directive.attr, `v-model:${b.prop}`));
    }
    return splices(m, root, list);
  },
};

export const nativeRule: Rule = {
  name: ".native",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    for (const l of m.findListeners(root)) {
      if (!l.modifiers.includes("native")) continue;
      list.push(renameSplice(l.directive.attr, l.directive.raw.replace(/\.native(?=\.|$)/, "")));
    }
    return splices(m, root, list);
  },
};

const KEYS: Record<string, string> = { "8": "delete", "9": "tab", "13": "enter", "27": "esc", "32": "space", "37": "left", "38": "up", "39": "right", "40": "down", "46": "delete" };

export const keyCodesRule: Rule = {
  name: "key codes",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    for (const l of m.findListeners(root)) {
      const numeric = l.modifiers.filter((x) => /^\d+$/.test(x));
      if (!numeric.length) continue;
      const unknown = numeric.find((x) => !KEYS[x]);
      if (unknown) {
        ctx.manual(l.element.line, `.${unknown}`, "Vue 3 has no key code modifiers; use the key's kebab-case name");
        continue;
      }
      list.push(renameSplice(l.directive.attr, l.directive.raw.replace(/\.(\d+)(?=\.|$)/g, (_, code: string) => `.${KEYS[code]}`)));
    }
    return splices(m, root, list);
  },
};

const HOOK_EVENTS: Record<string, string> = { beforeDestroy: "before-unmount", destroyed: "unmounted" };

export const hookEventsRule: Rule = {
  name: "@hook: events",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    for (const l of m.findListeners(root)) {
      const found = /^hook:(\w+)$/.exec(l.event ?? "");
      if (!found) continue;
      const hook = HOOK_EVENTS[found[1]] ?? kebab(found[1]);
      list.push(renameSplice(l.directive.attr, l.directive.raw.replace(/(@|v-on:)hook:\w+/, `$1vue:${hook}`)));
    }
    return splices(m, root, list);
  },
};

export const listenersRule: Rule = {
  name: "$listeners and $scopedSlots in templates",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    const edits: Edit[] = [];
    for (const d of m.findDirectives(root)) {
      if (d.name === "on" && !d.arg && d.value?.trim() === "$listeners") {
        const bindsAttrs = m.directivesOf(d.element).some((x) => x.name === "bind" && !x.arg && x.value?.trim() === "$attrs");
        if (bindsAttrs) edits.push(...m.removeAttribute(d.element, d.attr));
        else edits.push(...m.combineEdits(root, [...m.renameAttribute(d.element, d.attr, "v-bind"), ...m.replaceValue(d, "$attrs")]));
        continue;
      }
    }
    for (const item of [...m.findDirectives(root), ...m.findInterpolations(root)]) {
      for (const id of item.node?.findAll({ rule: { kind: "identifier", regex: "^\\$(scopedSlots|listeners)$" } }) ?? []) {
        if ("name" in item && item.name === "on" && !item.arg && item.value?.trim() === "$listeners") continue;
        edits.push(...m.lift(id, [id.replace(id.text() === "$scopedSlots" ? "$slots" : "$attrs")]));
      }
    }
    return [...edits, ...splices(m, root, list)];
  },
};

/** `slot="name"` and `slot-scope="props"` become `v-slot`. */
export const slotsRule: Rule = {
  name: "slot attributes",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const text = textOf(m, root);
    const list: Splice[] = [];
    for (const s of m.findSlotUses(root)) {
      if (s.syntax !== "attributes") continue;
      const el = s.element;
      if (s.name === null) {
        ctx.manual(el.line, ":slot", "write a dynamic slot name as <template #[name]>");
        continue;
      }
      const directive = `#${s.name}${s.props ? `="${s.props}"` : ""}`;
      if (el.tag === "template") {
        // <template slot="x" slot-scope="p"> → <template #x="p">
        const attrs = [s.slotAttr, s.scopeAttr].filter((a): a is NonNullable<typeof a> => !!a).sort((a, b) => a.start - b.start);
        list.push({ start: attrs[0].start, end: attrs[0].end, text: directive });
        if (attrs[1]) list.push(removeSplice(text, el, attrs[1]));
        continue;
      }
      // <p slot="x"> → <template #x><p></p></template>
      for (const attr of [s.slotAttr, s.scopeAttr]) if (attr) list.push(removeSplice(text, el, attr));
      list.push(...wrap(text, el, `<template ${directive}>`, "</template>"));
    }
    return splices(m, root, list);
  },
};

/** Splices that put `open` before the element and `close` after it: on lines of their own when the element starts its line. */
function wrap(text: string, el: { start: number; end: number }, open: string, close: string): Splice[] {
  const lineStart = text.lastIndexOf("\n", el.start - 1) + 1;
  if (!/^[ \t]*$/.test(text.slice(lineStart, el.start))) return [{ start: el.start, end: el.start, text: open }, { start: el.end, end: el.end, text: close }];
  const indent = indentAt(text, el.start);
  return [{ start: el.start, end: el.start, text: `${open}\n${indent}  ` }, { start: el.end, end: el.end, text: `\n${indent}${close}` }];
}

function indentAt(text: string, index: number): string {
  const lineStart = text.lastIndexOf("\n", index - 1) + 1;
  return /^[ \t]*/.exec(text.slice(lineStart, index))![0];
}

function removeSplice(text: string, element: Element, attr: { start: number; end: number }): Splice {
  let start = attr.start;
  while (start > element.start && /[ \t]/.test(text[start - 1])) start--;
  if (text[start - 1] === "\n") {
    let end = attr.end;
    while (/[ \t]/.test(text[end] ?? "")) end++;
    if (text[end] === "\n") return { start, end: end + 1, text: "" };
  }
  return { start, end: attr.end, text: "" };
}

/** `v-if` with `v-for` on one element: Vue 2 ran v-for first, Vue 3 runs v-if first. */
export const ifForRule: Rule = {
  name: "v-if with v-for",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const text = textOf(m, root);
    const list: Splice[] = [];
    for (const el of m.findElements(root)) {
      const ds = m.directivesOf(el);
      const vfor = ds.find((d) => d.name === "for");
      const vif = ds.find((d) => d.name === "if");
      if (!vfor || !vif) continue;
      if (el.tag === "template") {
        ctx.manual(el.line, "v-if with v-for", "Vue 3 runs v-if before v-for; move the v-if inside this <template>");
        continue;
      }
      const key = ds.find((d) => d.name === "bind" && d.arg === "key");
      list.push(removeSplice(text, el, vfor.attr));
      if (key) list.push(removeSplice(text, el, key.attr));
      const open = `<template ${vfor.attr.name}="${vfor.value}"${key ? ` ${key.attr.name}="${key.value}"` : ""}>`;
      list.push(...wrap(text, el, open, "</template>"));
    }
    return splices(m, root, list);
  },
};

/** `<template v-for>`: Vue 3 wants the key on the template, not its child. */
export const templateKeyRule: Rule = {
  name: "key on <template v-for>",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const text = textOf(m, root);
    const list: Splice[] = [];
    for (const el of m.findElements(root, "template")) {
      const ds = m.directivesOf(el);
      if (!ds.some((d) => d.name === "for") || ds.some((d) => d.name === "bind" && d.arg === "key")) continue;
      const children = m.findElements(root).filter((c) => m.parentOf(c)?.start === el.start);
      const keyed = children.map((c) => ({ c, key: m.directivesOf(c).find((d) => d.name === "bind" && d.arg === "key") })).filter((x) => x.key);
      if (!keyed.length) continue;
      const values = new Set(keyed.map((x) => x.key!.value));
      if (keyed.length !== 1 && values.size !== 1) {
        ctx.manual(el.line, "key on <template v-for>", "Vue 3 wants one key on the <template v-for>; its children have different keys");
        continue;
      }
      const first = keyed[0].key!;
      for (const x of keyed) list.push(removeSplice(text, x.c, x.key!.attr));
      const forAttr = ds.find((d) => d.name === "for")!.attr;
      list.push({ start: forAttr.end, end: forAttr.end, text: ` ${first.attr.name}="${first.value}"` });
    }
    return splices(m, root, list);
  },
};

/** `v-bind="obj"` with attributes before it: Vue 2 let the attributes win, Vue 3 lets the later one win. */
export const bindOrderRule: Rule = {
  name: "v-bind order",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const text = textOf(m, root);
    const list: Splice[] = [];
    for (const el of m.findElements(root)) {
      const spread = m.directivesOf(el).find((d) => d.name === "bind" && !d.arg);
      if (!spread || el.attrs[0] === spread.attr) continue;
      const before = el.attrs.slice(0, el.attrs.indexOf(spread.attr));
      if (!before.some((a) => !/^(v-(if|else|else-if|for|show|slot)|#)/.test(a.name) && a.name !== "key" && a.name !== ":key" && a.name !== "ref")) continue;
      const first = el.attrs[0];
      list.push(removeSplice(text, el, spread.attr));
      list.push({ start: first.start, end: first.start, text: `${text.slice(spread.attr.start, spread.attr.end)} ` });
    }
    return splices(m, root, list);
  },
};

export const isRule: Rule = {
  name: "is on elements",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const list: Splice[] = [];
    for (const el of m.findElements(root)) {
      if (el.tag === "component") continue;
      const is = m.attributeOf(el, "is");
      if (is && typeof is.value === "string" && !is.value.startsWith("vue:")) list.push({ start: is.valueStart, end: is.valueEnd, text: `vue:${is.value}` });
      if (m.directivesOf(el).some((d) => d.name === "bind" && d.arg === "is")) ctx.manual(el.line, ":is", "Vue 3 reads :is on an element as an attribute; use <component :is>");
    }
    return splices(m, root, list);
  },
};

const TRANSITION_ATTRS: Record<string, string> = { "enter-class": "enter-from-class", "leave-class": "leave-from-class", enterClass: "enterFromClass", leaveClass: "leaveFromClass" };

export const transitionsRule: Rule = {
  name: "transitions",
  files: "vue",
  run(root, ctx) {
    const { m } = ctx;
    const sfc = m.sfcOf(root);
    const list: Splice[] = [];
    for (const el of m.findElements(root)) {
      const tag = el.tag.toLowerCase();
      if (tag !== "transition" && tag !== "transition-group" && tag !== "transitiongroup") continue;
      for (const attr of el.attrs) {
        const bare = attr.name.replace(/^(:|v-bind:)/, "");
        const to = TRANSITION_ATTRS[bare];
        if (to) list.push(renameSplice(attr, attr.name.slice(0, attr.name.length - bare.length) + to));
      }
      if (tag !== "transition" && !el.attrs.some((a) => /^(:|v-bind:)?tag$/.test(a.name))) {
        const at = el.start + 1 + el.tag.length;
        list.push({ start: at, end: at, text: ` tag="span"` });
      }
    }
    // .x-enter and .x-leave in styles are .x-enter-from and .x-leave-from.
    for (const style of sfc.styles) {
      style.text.replace(/(\.[\w-]*?-?(?:v-)?)(enter|leave)(?![\w-])/g, (match, prefix: string, which: string, offset: number) => {
        const start = style.start + offset + prefix.length + which.length;
        list.push({ start, end: start, text: "-from" });
        return match;
      });
    }
    return splices(m, root, list);
  },
};

export { isIdentifierName };
export type { RuleContext };
