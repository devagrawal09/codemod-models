// <router-link> and <router-view> in .vue templates: tag and event to
// `custom` + v-slot, exact and exact-path, append, a scoped slot's
// `custom`, and views wrapped in <transition>/<keep-alive> or given content.

import type { SgNode } from "codemod/ast-grep";
import { sfcOf, type RouterLink, type Splice } from "@codemod-models/vue-router-3";

import { emptyPlan, manual, models, namedChildren, stringValue, type MigrateOptions, type Plan } from "./shared.ts";

type Attr = RouterLink["element"]["attrs"][number];

const LINK_ATTRS = new Set([
  "to", "replace", "append", "tag", "active-class", "activeClass", "exact", "exact-path", "exactPath",
  "exact-active-class", "exactActiveClass", "event", "aria-current-value", "ariaCurrentValue", "custom",
]);
const STAYS = new Set(["v-if", "v-else-if", "v-else", "v-for", "key", "ref", "v-slot", "slot"]);

function bareName(attr: Attr): string {
  return attr.name.replace(/^(v-bind:|:)/, "");
}

/** Whether a static boolean prop is on (`exact`, `exact=""`, `exact="true"`). */
function isOn(prop: { value: string | null } | undefined): boolean {
  return !!prop && prop.value !== null && prop.value !== "false";
}

export function templatesPlan(root: SgNode, options: MigrateOptions = {}): Plan {
  const { v3, v4 } = models();
  const plan = emptyPlan();
  for (const link of v3.findRouterLinks(root)) linkPlan(link, options, plan);
  for (const view of v3.findRouterViews(root)) {
    if (view.slot || (!view.wrappers.length && !view.hasContent)) continue;
    if (view.directives.some((d) => d.name === "for")) {
      plan.manual.push(manual(view.node, view.file, view.line, "<router-view v-for>", "Vue Router 4 renders the route component through <router-view v-slot=\"{ Component }\">; move the wrappers and content inside it by hand"));
      continue;
    }
    plan.splices.push(...v4.slotRouterView(view.element, view.wrappers));
  }
  return plan;
}

function linkPlan(link: RouterLink, options: MigrateOptions, plan: Plan): void {
  const { v4 } = models();
  const { props } = link;
  const text = sfcOf(link.node).text;
  const where = (api: string, reason: string) => plan.manual.push(manual(link.node, link.file, link.line, api, reason));

  // Bound props this migration can't read.
  for (const name of ["tag", "exact", "exact-path", "append"] as const) {
    if (props[name]?.bound) {
      where(`<router-link :${name}>`, name === "tag" ? "Vue Router 4 removed tag; render the element with custom and v-slot=\"{ navigate, href, isActive }\"" : name === "append" ? "Vue Router 4 removed append; build the path from $route.path" : "Vue Router 4 removed exact; use exact-active-class for the exact-match class");
      return;
    }
  }

  const remove: Attr[] = [];
  const add: string[] = [];
  const rename: { attr: Attr; text: string }[] = [];

  // exact / exact-path: the active class applied only on an exact match.
  const exact = isOn(props.exact) || isOn(props["exact-path"]);
  for (const name of ["exact", "exact-path"] as const) if (props[name]) remove.push(props[name]!.attr);
  const activeClass = props["active-class"];
  const exactActiveClass = props["exact-active-class"];
  if (activeClass?.bound || exactActiveClass?.bound) {
    if (exact) {
      where("<router-link exact :active-class>", "Vue Router 4 removed exact; bind the class to exact-active-class instead");
      return;
    }
  }

  // append: a relative `to` resolved from the current path.
  let toText: string | null = null;
  if (props.append) {
    remove.push(props.append.attr);
    if (isOn(props.append) && link.to !== null && !link.to.startsWith("/")) {
      remove.push(props.to!.attr);
      toText = `:to="$route.path.replace(/\\/$/, '') + '/${link.to.replace(/'/g, "\\'")}'"`;
    } else if (isOn(props.append) && link.to === null) {
      where("<router-link append>", "Vue Router 4 removed append; build the path from $route.path (e.g. :to=\"$route.path + '/child'\")");
      return;
    }
  }

  // tag / event, and a scoped slot (Vue Router 3 rendered only the slot).
  const tag = props.tag?.value ?? null;
  const events = eventsOf(link);
  if (events === null) {
    where("<router-link :event>", "Vue Router 4 removed event; render the element with custom and v-slot=\"{ navigate }\", calling navigate on the events you need");
    return;
  }
  if (link.slot) {
    for (const name of ["tag", "event"] as const) if (props[name]) remove.push(props[name]!.attr);
    if (!props.custom) add.push("custom");
  } else if ((tag && tag !== "a") || (events.length && events.join() !== "click")) {
    const as = tag ?? "a";
    const moved: string[] = [];
    for (const attr of link.element.attrs) {
      const name = bareName(attr);
      if (LINK_ATTRS.has(name) || STAYS.has(name) || attr.name.startsWith("#") || attr.name.startsWith("v-slot")) continue;
      const listener = /^(@|v-on:)/.test(attr.name);
      if (listener && !/\.native\b/.test(attr.name)) continue;
      moved.push(listener ? text.slice(attr.start, attr.end).replace(/\.native\b/, "") : text.slice(attr.start, attr.end));
      remove.push(attr);
    }
    for (const name of ["tag", "event", "active-class", "exact-active-class"] as const) if (props[name]) remove.push(props[name]!.attr);
    const classes = {
      active: activeClass?.value ?? options.linkActiveClass ?? "router-link-active",
      exactActive: exactActiveClass?.value ?? options.linkExactActiveClass ?? "router-link-exact-active",
      activeWhenExact: exact,
    };
    plan.splices.push(
      ...v4.renderLinkAs(link.element, {
        as,
        attrs: moved,
        removeAttrs: remove,
        linkAttrs: toText ? [toText] : [],
        events: events.length ? events : ["click"],
        classes,
        anchor: as !== "a" ? link.anchor : null,
      }),
    );
    return;
  } else {
    for (const name of ["tag", "event"] as const) if (props[name]) remove.push(props[name]!.attr);
  }

  if (exact && activeClass && !activeClass.bound) {
    // The class applied only on an exact match: that is exact-active-class now.
    if (exactActiveClass) {
      remove.push(activeClass.attr);
      const merged = [...new Set([...(exactActiveClass.value ?? "").split(/\s+/), ...(activeClass.value ?? "").split(/\s+/)].filter(Boolean))].join(" ");
      rename.push({ attr: exactActiveClass.attr, text: `exact-active-class="${merged}"` });
    } else rename.push({ attr: activeClass.attr, text: `exact-active-class="${activeClass.value ?? ""}"` });
  }
  if (toText) add.push(toText);

  for (const attr of dedupeAttrs(remove)) plan.splices.push(removeAttrSplice(text, link.element, attr));
  for (const { attr, text: next } of rename) plan.splices.push({ start: attr.start, end: attr.end, text: next });
  const removed = new Set(remove.map((a) => a.start));
  for (const attribute of add) plan.splices.push(addAttrSplice(text, link.element, attribute, removed));
}

/** The events that navigate: `event="dblclick"`, `:event="['mousedown', 'touchstart']"`; [] for the default; null when computed. */
function eventsOf(link: RouterLink): string[] | null {
  const prop = link.props.event;
  if (!prop) return [];
  if (!prop.bound) return (prop.value ?? "").split(/\s+/).filter(Boolean);
  const node = prop.node;
  if (node?.is("array")) {
    const items = namedChildren(node).map((n) => stringValue(n));
    return items.every((i): i is string => i !== null) ? items : null;
  }
  const single = stringValue(node);
  return single === null ? null : [single];
}

function dedupeAttrs(attrs: Attr[]): Attr[] {
  const seen = new Set<number>();
  return attrs.filter((a) => (seen.has(a.start) ? false : (seen.add(a.start), true)));
}

/** Removes an attribute with the space before it (and its own line, when it has one). */
function removeAttrSplice(text: string, element: RouterLink["element"], attr: Attr): Splice {
  let start = attr.start;
  while (start > element.start && /[ \t]/.test(text[start - 1])) start--;
  if (text[start - 1] === "\n" || text[start - 1] === "\r") {
    let end = attr.end;
    while (/[ \t]/.test(text[end] ?? "")) end++;
    if (text[end] === "\n") return { start, end: end + 1, text: "" };
  }
  return { start, end: attr.end, text: "" };
}

/** Adds an attribute after the last one that stays, on its own line when the others are. */
function addAttrSplice(text: string, element: RouterLink["element"], attribute: string, removed: Set<number>): Splice {
  const kept = element.attrs.filter((a) => !removed.has(a.start));
  const last = kept[kept.length - 1];
  const at = last ? last.end : element.start + 1 + element.tag.length;
  if (last && /\n[ \t]*$/.test(text.slice(element.start, last.start))) {
    const indent = /\n([ \t]*)$/.exec(text.slice(element.start, last.start))![1];
    return { start: at, end: at, text: `\n${indent}${attribute}` };
  }
  return { start: at, end: at, text: ` ${attribute}` };
}
