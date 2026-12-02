// <router-link> and <router-view> in .vue templates.

import type { SgNode } from "codemod/ast-grep";

import { fileRootOf, isSfcRoot, sfcOf } from "./sfc.ts";
import { directivesOf, findElements, readDirective, type Directive, type Element } from "./template.ts";

/** The props `<RouterLink>` takes in Vue Router 4. */
export const LINK_PROPS = [
  "to",
  "replace",
  "custom",
  "active-class",
  "exact-active-class",
  "aria-current-value",
  "view-transition",
] as const;

export type LinkPropName = (typeof LINK_PROPS)[number];

export interface LinkProp {
  /** The prop's name, kebab-case (`active-class`). */
  name: LinkPropName;
  /** The value of a static attribute (`""` for a bare one like `custom`); null when bound. */
  value: string | null;
  /** The bound expression (`:to="{ name: 'home' }"`); null when static or bound to nothing parseable. */
  node: SgNode | null;
  bound: boolean;
  /** The attribute as written, with its position in the file. */
  attr: Element["attrs"][number];
}

export interface RouterLink {
  /** The .vue file's root (template elements have no node of their own). */
  node: SgNode;
  element: Element;
  /** The tag as written: `router-link` or `RouterLink`. */
  tag: string;
  /** The props given, by kebab-case name. */
  props: Partial<Record<LinkPropName, LinkProp>>;
  /** The `to` target when it is a static string. */
  to: string | null;
  /** The bound `:to` expression. */
  toNode: SgNode | null;
  /** The scoped slot (`v-slot="{ href, navigate }"`), if any. */
  slot: Directive | null;
  /** Whether the link renders only its slot (`custom`). */
  custom: boolean;
  /** The first `<a>` inside the link. */
  anchor: Element | null;
  /** Elements directly inside the link. */
  children: Element[];
  /** Whether the link has content (text or elements). */
  hasContent: boolean;
  file: string;
  line: number;
}

const LINK_TAGS = ["router-link", "RouterLink"];
const VIEW_TAGS = ["router-view", "RouterView"];

function kebab(name: string): string {
  return name.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
}

/** Every `<RouterLink>` (or `<router-link>`) in a .vue file's template. */
export function findRouterLinks(root: SgNode): RouterLink[] {
  const top = fileRootOf(root);
  if (!isSfcRoot(top)) return [];
  const all = findElements(top);
  return all.filter((e) => LINK_TAGS.includes(e.tag)).map((element) => linkOf(top, element, all));
}

function linkOf(top: SgNode, element: Element, all: Element[]): RouterLink {
  const props: Partial<Record<LinkPropName, LinkProp>> = {};
  const directives = directivesOf(element);
  for (const attr of element.attrs) {
    const directive = readDirective(attr);
    let name: string;
    let bound = false;
    if (directive) {
      if (directive.name !== "bind" || !directive.arg || directive.dynamicArg) continue;
      name = kebab(directive.arg);
      bound = true;
    } else name = kebab(attr.name);
    if (!(LINK_PROPS as readonly string[]).includes(name)) continue;
    const node = bound ? (directives.find((d) => d.attr.start === attr.start)?.node ?? null) : null;
    props[name as LinkPropName] = { name: name as LinkPropName, value: bound ? null : (attr.value ?? ""), node, bound, attr };
  }
  const inside = all.filter((e) => e.start >= element.startTagEnd && e.end <= element.endTagStart && e !== element);
  const children = directChildren(element, inside);
  return {
    node: top,
    element,
    tag: element.tag,
    props,
    to: props.to && !props.to.bound ? props.to.value : null,
    toNode: props.to?.node ?? null,
    slot: directives.find((d) => d.name === "slot") ?? null,
    custom: !!props.custom && (props.custom.value !== null || props.custom.node?.text() !== "false"),
    anchor: inside.find((e) => e.tag === "a") ?? null,
    children,
    hasContent: !element.selfClosing && hasContent(top, element, inside),
    file: sfcOf(top).file,
    line: element.line,
  };
}

function directChildren(parent: Element, inside: Element[]): Element[] {
  return inside.filter((e) => !inside.some((o) => o !== e && o.start < e.start && e.end <= o.end && o.startTagEnd <= e.start));
}

function hasContent(top: SgNode, element: Element, inside: Element[]): boolean {
  if (inside.length) return true;
  const text = sfcOf(top).text.slice(element.startTagEnd, element.endTagStart);
  return text.replace(/<!--[\s\S]*?-->/g, "").trim() !== "";
}

// ---------------------------------------------------------------- router-view

export interface RouterView {
  node: SgNode;
  element: Element;
  /** `router-view` or `RouterView`. */
  tag: string;
  /** The named view, when static (`name="sidebar"`). */
  name: string | null;
  /** The bound `:route` expression (a route to display instead of the current one). */
  routeNode: SgNode | null;
  /** The scoped slot (`v-slot="{ Component }"`), if any. */
  slot: Directive | null;
  /**
   * `<transition>` and `<keep-alive>` elements wrapped around the view, the
   * nearest first, each holding nothing but the next.
   */
  wrappers: Element[];
  /** Whether the view has content (passed to the route component's default slot). */
  hasContent: boolean;
  /** The view's directives (`v-if`, `:key`...). */
  directives: Directive[];
  file: string;
  line: number;
}

const WRAPPERS = ["transition", "keep-alive", "Transition", "KeepAlive"];

/** Every `<RouterView>` (or `<router-view>`) in a .vue file's template. */
export function findRouterViews(root: SgNode): RouterView[] {
  const top = fileRootOf(root);
  if (!isSfcRoot(top)) return [];
  const all = findElements(top);
  return all
    .filter((e) => VIEW_TAGS.includes(e.tag))
    .map((element) => {
      const inside = all.filter((e) => e.start >= element.startTagEnd && e.end <= element.endTagStart && e !== element);
      const wrappers: Element[] = [];
      let current = element;
      for (;;) {
        const parent = parentOf(current, all);
        if (!parent || !WRAPPERS.includes(parent.tag)) break;
        if (!onlyChild(top, parent, current, all)) break;
        wrappers.push(parent);
        current = parent;
      }
      const nameAttr = element.attrs.find((a) => a.name === "name");
      const directives = directivesOf(element);
      return {
        node: top,
        element,
        tag: element.tag,
        name: nameAttr ? (nameAttr.value ?? "") : null,
        routeNode: directives.find((d) => d.name === "bind" && d.arg === "route")?.node ?? null,
        slot: directives.find((d) => d.name === "slot") ?? null,
        wrappers,
        hasContent: !element.selfClosing && hasContent(top, element, inside),
        directives,
        file: sfcOf(top).file,
        line: element.line,
      };
    });
}

/** The element directly holding `element`, or null at the template's top. */
export function parentOf(element: Element, all: Element[]): Element | null {
  let best: Element | null = null;
  for (const e of all) {
    if (e === element) continue;
    if (e.startTagEnd <= element.start && element.end <= e.endTagStart && (!best || e.start > best.start)) best = e;
  }
  return best;
}

/** Whether `child` is all `parent` holds, apart from whitespace and comments. */
function onlyChild(top: SgNode, parent: Element, child: Element, all: Element[]): boolean {
  const text = sfcOf(top).text;
  const rest = text.slice(parent.startTagEnd, child.start) + text.slice(child.end, parent.endTagStart);
  return rest.replace(/<!--[\s\S]*?-->/g, "").trim() === "" && !all.some((e) => e !== child && e.start >= parent.startTagEnd && e.end <= parent.endTagStart && !(e.start >= child.start && e.end <= child.end));
}
