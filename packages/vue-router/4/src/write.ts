// Write helpers: Vue Router 4 code for codemods to emit. Script helpers
// return Edits on the node's own tree (for a .vue block, lift them with the
// block reader's liftEdits); template helpers return Splices on the .vue
// file's text (turn them into Edits with spliceEdits, with other splices of
// the same file).

import type { Edit, SgNode } from "codemod/ast-grep";
import { code, ensureImport, insertBefore, replace, type Code, type Value } from "codemod/ast-edit";

import { at, namedChildren } from "./bindings.ts";
import { HISTORIES, type HistoryKind } from "./routers.ts";
import { sfcOf, type Splice, type TemplateAttr } from "./sfc.ts";
import type { Element } from "./template.ts";

/** Imports `name` from `vue-router` into `node`'s file: the local name to use and the edits. */
export function importApi(node: SgNode, name: string): { name: string; edits: Edit[] } {
  const { name: local, edit } = ensureImport(node, { from: "vue-router", name });
  return { name: local, edits: edit ? [edit] : [] };
}

/**
 * A history for `createRouter`'s `history` option, as source text with its
 * import: `createWebHistory(base)`, `createWebHashHistory(base)` or
 * `createMemoryHistory(base)`. `base` is a node (its text) or source text.
 */
export function buildHistory(node: SgNode, kind: HistoryKind, base?: SgNode | string | null): { code: string; edits: Edit[] } {
  const { name, edits } = importApi(node, HISTORIES[kind]);
  const baseText = typeof base === "string" ? base : (base?.text() ?? "");
  return { code: `${name}(${baseText})`, edits };
}

/**
 * Replaces `node` with `createRouter(options)`, with the import. `options`
 * is a node (copied, so edits inside it land in the copy) or source text.
 */
export function replaceWithCreateRouter(node: SgNode, options: Value): Edit[] {
  const { name, edits } = importApi(node, "createRouter");
  return [...edits, replace(node, code(`${name}($OPTIONS)`, { OPTIONS: options }))];
}

/** Adds `key: value` as the first entry of an object literal (router options, a route record). */
export function addOption(object: SgNode, key: string, value: string): Edit {
  if (!object.is("object")) throw new Error(`${at(object)}: addOption() takes an object literal`);
  const first = namedChildren(object)[0];
  if (first) {
    // insertBefore() adds the comma only when the entries are on their own lines.
    const edit = insertBefore(first, `${key}: ${value}`);
    if (!/,\s*$/.test(edit.insertedText)) edit.insertedText = edit.insertedText.replace(/\s*$/, (space) => `,${space || " "}`);
    return edit;
  }
  return replace(object, `{ ${key}: ${value} }`);
}

/** Replaces an object entry (`mode: "history"`) with `key: value`. */
export function replaceOption(entry: SgNode, key: string, value: string): Edit {
  if (!entry.is("pair") && !entry.is("shorthand_property_identifier") && !entry.is("method_definition")) {
    throw new Error(`${at(entry)}: replaceOption() takes an object entry`);
  }
  return replace(entry, `${key}: ${value}`);
}

/**
 * Replaces `node` (a statement or expression) with
 * `router.isReady().then(whenReady).catch(whenFailed)`; either callback may be
 * left out.
 */
export function replaceWithIsReady(node: SgNode, router: SgNode, whenReady?: SgNode | null, whenFailed?: SgNode | null): Edit[] {
  let template = "$ROUTER.isReady()";
  const values: Record<string, Value> = { ROUTER: router };
  if (whenReady) {
    template += ".then($READY)";
    values.READY = whenReady;
  }
  if (whenFailed) {
    template += ".catch($ERROR)";
    values.ERROR = whenFailed;
  }
  return [replace(node, code(template, values))];
}

/** Replaces `node` with `routes.forEach((route) => router.addRoute(route))`. */
export function replaceWithAddRouteLoop(node: SgNode, router: SgNode, routes: SgNode): Edit[] {
  return [replace(node, code("$ROUTES.forEach((route) => $ROUTER.addRoute(route))", { ROUTES: routes, ROUTER: router }))];
}

/**
 * The components a location matches, as an expression:
 * `router.currentRoute.value.matched.flatMap(...)` for the current route,
 * or `router.resolve(location).matched.flatMap(...)`.
 */
export function matchedComponents(router: SgNode, location?: SgNode | null): Code {
  const flat = ".matched.flatMap((record) => Object.values(record.components ?? {}))";
  return location
    ? code(`$ROUTER.resolve($LOCATION)${flat}`, { ROUTER: router, LOCATION: location })
    : code(`$ROUTER.currentRoute.value${flat}`, { ROUTER: router });
}

/** A catch-all path: `/:pathMatch(.*)*` (each segment as an array), or `prefix:name(.*)` inside a segment. */
export function catchAllPath(prefix = "/", name = "pathMatch", repeatable = true): string {
  return `${prefix}:${name}(.*)${repeatable ? "*" : ""}`;
}

/** Reads a ref's value: `router.currentRoute` becomes `router.currentRoute.value`. */
export function readRefValue(member: SgNode): Edit {
  return replace(member, code("$REF.value", { REF: member }));
}

// ---------------------------------------------------------------- templates

export interface RenderLinkOptions {
  /** The element the link renders, inside `custom` (`li`, `button`, `a`). */
  as: string;
  /** Attributes for that element, as written (`class="nav-item"`, `@click="track"`). */
  attrs?: string[];
  /** Attributes to take off the link (because they move, or no longer apply). */
  removeAttrs?: TemplateAttr[];
  /** Attributes to add to the link, as written (`:to="..."`). */
  linkAttrs?: string[];
  /** The DOM events that navigate (default `click`). */
  events?: string[];
  /**
   * Classes the element gets while its route is active: `active` while
   * `isActive` (or `isExactActive` when `activeWhenExact`), `exactActive`
   * while `isExactActive`. `false` adds none.
   */
  classes?: { active?: string | null; exactActive?: string | null; activeWhenExact?: boolean } | false;
  /**
   * An `<a>` inside the link to give the `href` and the listeners to,
   * instead of the element.
   */
  anchor?: Pick<Element, "start" | "startTagEnd" | "selfClosing" | "tag"> | null;
}

type LinkElement = Pick<Element, "sfcNode" | "tag" | "attrs" | "start" | "startTagEnd" | "endTagStart" | "end" | "selfClosing" | "line">;

/**
 * Makes a `<RouterLink>` render `<as>` through its slot:
 * `<RouterLink to="/x" custom v-slot="{ href, navigate, isActive }"><li
 * :class="{ active: isActive }" @click="navigate" @keypress.enter="navigate"
 * role="link">...</li></RouterLink>`. An `<a>` gets `:href="href"`.
 * Throws when the link already has a slot.
 */
export function renderLinkAs(link: LinkElement, options: RenderLinkOptions): Splice[] {
  const text = sfcOf(link.sfcNode).text;
  const file = sfcOf(link.sfcNode).file || "the template";
  if (link.attrs.some((a) => a.name === "v-slot" || a.name.startsWith("v-slot:") || a.name.startsWith("#"))) {
    throw new Error(`${file}:${link.line}: renderLinkAs(): the link already has a slot`);
  }
  const removed = new Set((options.removeAttrs ?? []).map((a) => a.start));
  const kept = link.attrs.filter((a) => !removed.has(a.start) && a.name !== "custom");
  const events = options.events?.length ? options.events : ["click"];
  const slotProps = new Set<string>(["navigate"]);

  const classes = options.classes === false ? null : (options.classes ?? {});
  const classEntries: string[] = [];
  if (classes) {
    const active = classes.active === undefined ? "router-link-active" : classes.active;
    const exact = classes.exactActive === undefined ? "router-link-exact-active" : classes.exactActive;
    const activeFlag = classes.activeWhenExact ? "isExactActive" : "isActive";
    if (active && exact && active === exact) {
      classEntries.push(`${classKey(active)}: isExactActive`);
      slotProps.add("isExactActive");
    } else {
      if (active) {
        classEntries.push(`${classKey(active)}: ${activeFlag}`);
        slotProps.add(activeFlag);
      }
      if (exact) {
        classEntries.push(`${classKey(exact)}: isExactActive`);
        slotProps.add("isExactActive");
      }
    }
  }

  const listenerAttrs = (tag: string) => {
    const out: string[] = [];
    if (tag === "a") {
      out.push(':href="href"');
      slotProps.add("href");
    }
    for (const event of events) out.push(`@${event}="navigate"`);
    if (tag !== "a" && !events.some((e) => e.startsWith("keypress") || e.startsWith("keydown"))) out.push('@keypress.enter="navigate"', 'role="link"');
    return out;
  };

  const inner: string[] = [];
  const moved = [...(options.attrs ?? [])];
  const boundClass = moved.findIndex((a) => /^(:|v-bind:)class=/.test(a));
  if (classEntries.length) {
    const object = `{ ${classEntries.join(", ")} }`;
    if (boundClass >= 0) {
      const expr = moved[boundClass].replace(/^(:|v-bind:)class=(["'])([\s\S]*)\2$/, "$3");
      moved[boundClass] = `:class="[${expr}, ${object}]"`;
    } else moved.push(`:class="${object}"`);
  }
  inner.push(...moved);
  const splices: Splice[] = [];
  if (options.anchor) {
    const anchorAttrs = listenerAttrs("a");
    const end = options.anchor.startTagEnd - (options.anchor.selfClosing ? 2 : 1);
    splices.push({ start: end, end, text: ` ${anchorAttrs.join(" ")}` });
  } else inner.push(...listenerAttrs(options.as));

  const slot = `v-slot="{ ${[...ORDER].filter((p) => slotProps.has(p)).join(", ")} }"`;
  const linkAttrs = [...kept.map((a) => text.slice(a.start, a.end)), ...(options.linkAttrs ?? [])];
  const linkStart = `<${link.tag}${linkAttrs.map((a) => ` ${a}`).join("")} custom ${slot}>`;
  const innerStart = `<${options.as}${inner.map((a) => ` ${a}`).join("")}>`;
  if (link.selfClosing) {
    splices.push({ start: link.start, end: link.end, text: `${linkStart}${innerStart}</${options.as}></${link.tag}>` });
    return splices;
  }
  splices.push({ start: link.start, end: link.startTagEnd, text: linkStart + innerStart });
  splices.push({ start: link.endTagStart, end: link.endTagStart, text: `</${options.as}>` });
  return splices;
}

const ORDER = ["href", "navigate", "isActive", "isExactActive"];

function classKey(name: string): string {
  return /^[A-Za-z_$][\w$]*$/.test(name) ? name : `'${name.replace(/'/g, "\\'")}'`;
}

type ViewElement = Pick<Element, "sfcNode" | "tag" | "attrs" | "start" | "startTagEnd" | "endTagStart" | "end" | "selfClosing" | "line">;

/**
 * Renders a `<RouterView>`'s route component through its slot, inside the
 * elements now wrapped around the view (`<transition>`, `<keep-alive>`):
 * `<RouterView v-slot="{ Component }"><transition><component :is="Component" /></transition></RouterView>`.
 * `keep` names the view's attributes that stay on it (`name`, `:route`);
 * the rest go on `<component>`, and so does the view's content (its slot).
 */
export function slotRouterView(
  view: ViewElement,
  wrappers: readonly Pick<Element, "start" | "end">[] = [],
  keep: readonly string[] = ["name", ":name", "v-bind:name", ":route", "v-bind:route"],
): Splice[] {
  const sfc = sfcOf(view.sfcNode);
  const text = sfc.text;
  if (view.attrs.some((a) => a.name === "v-slot" || a.name.startsWith("v-slot:") || a.name.startsWith("#"))) {
    throw new Error(`${sfc.file || "the template"}:${view.line}: slotRouterView(): the view already has a slot`);
  }
  const outer = wrappers.length ? wrappers[wrappers.length - 1] : view;
  const kept = view.attrs.filter((a) => keep.includes(a.name));
  const moved = view.attrs.filter((a) => !keep.includes(a.name));
  const componentAttrs = [':is="Component"', ...moved.map((a) => text.slice(a.start, a.end))].join(" ");
  const content = view.selfClosing ? "" : text.slice(view.startTagEnd, view.endTagStart);
  const component = content.trim() ? `<component ${componentAttrs}>${content}</component>` : `<component ${componentAttrs} />`;
  const middle = text.slice(outer.start, view.start) + component + text.slice(view.end, outer.end);
  const viewStart = `<${view.tag}${kept.map((a) => ` ${text.slice(a.start, a.end)}`).join("")} v-slot="{ Component }">`;
  const lineStart = text.lastIndexOf("\n", outer.start - 1) + 1;
  const indent = /^[ \t]*$/.test(text.slice(lineStart, outer.start)) ? text.slice(lineStart, outer.start) : null;
  if (indent === null || !wrappers.length) {
    return [{ start: outer.start, end: outer.end, text: `${viewStart}${middle}</${view.tag}>` }];
  }
  const step = /\t/.test(indent) ? "\t" : "  ";
  const reindented = middle
    .split("\n")
    .map((line, i) => (i === 0 ? `${indent}${step}${line}` : line.trim() ? `${step}${line}` : line))
    .join("\n");
  return [{ start: outer.start, end: outer.end, text: `${viewStart}\n${reindented}\n${indent}</${view.tag}>` }];
}
