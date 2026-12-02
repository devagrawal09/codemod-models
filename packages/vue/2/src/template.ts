// Vue 2 templates: elements, directives with their parsed expressions,
// interpolations and filters, and edits back to the .vue file.

import type { SgNode } from "codemod/ast-grep";

import {
  attrMap,
  contentOf,
  expressionGrammar,
  fileRootOf,
  isSfcRoot,
  lineOf,
  parseBlock,
  sfcOf,
  spliceEdits,
  walkElements,
  type BlockKind,
  type Sfc,
  type Splice,
  type TemplateAttr,
  type TemplateChild,
  type TemplateElement,
} from "./sfc.ts";

export interface Element {
  /** The .vue file's root, for edits. */
  sfcNode: SgNode;
  tag: string;
  /** Attributes as written, with positions in the file. */
  attrs: TemplateAttr[];
  start: number;
  startTagEnd: number;
  endTagStart: number;
  end: number;
  selfClosing: boolean;
  /** The parent element's tag, or null at the template's top. */
  parentTag: string | null;
  /** 1-based line in the file. */
  line: number;
}

export interface Directive {
  /** The value's parsed expression (or statements, parameters, `v-for` arrow), or null for a bare directive. */
  node: SgNode | null;
  /** The .vue file's root, for edits. */
  sfcNode: SgNode;
  /** `bind`, `on`, `if`, `for`, `model`, `slot`, `show`, a custom directive's name... */
  name: string;
  /** `class` in `:class`, `click` in `@click`, `header` in `v-slot:header`; `[key]` for a dynamic one. */
  arg: string | null;
  dynamicArg: boolean;
  modifiers: string[];
  /** The attribute's name as written (`@click.prevent`). */
  raw: string;
  value: string | null;
  attr: TemplateAttr;
  element: Element;
}

export interface Interpolation {
  /** The parsed expression inside `{{ }}`. */
  node: SgNode | null;
  sfcNode: SgNode;
  start: number;
  end: number;
  exprStart: number;
  exprEnd: number;
  /** The enclosing element. */
  element: Element | null;
  line: number;
}

/** A filter applied with `|` in `{{ }}` or `v-bind`: `{{ date | format("LL") }}`. */
export interface FilterUse {
  /** The whole `input | filter` binary expression. */
  node: SgNode;
  /** The filter's name. */
  name: string;
  nameNode: SgNode;
  /** The value filtered (the left side). */
  inputNode: SgNode;
  /** Extra arguments: `format("LL")` gives `"LL"`. */
  argNodes: SgNode[];
  /** Where the filter is: an interpolation or a `v-bind`. */
  in: "interpolation" | "bind";
  line: number;
}

interface Parsed {
  elements: Element[];
  directives: Directive[];
  interpolations: Interpolation[];
}

const parsedCache = new Map<string, Parsed>();

/** The template's elements, directives and interpolations, parsed once per file text. */
export function templateOf(root: SgNode): Parsed {
  const top = fileRootOf(root);
  const empty: Parsed = { elements: [], directives: [], interpolations: [] };
  if (!isSfcRoot(top)) return empty;
  const sfc = sfcOf(top);
  const key = `${sfc.file}\0${sfc.text}`;
  const cached = parsedCache.get(key);
  if (cached) return cached;
  if (parsedCache.size > 200) parsedCache.clear();
  const parsed: Parsed = { elements: [], directives: [], interpolations: [] };
  if (sfc.template && sfc.template.lang === "html") {
    const grammar = expressionGrammar(sfc);
    const toElement = new Map<TemplateElement, Element>();
    const elementOf = (el: TemplateElement): Element => {
      const found = toElement.get(el);
      if (found) return found;
      const made: Element = {
        sfcNode: top,
        tag: el.tag,
        attrs: el.attrs,
        start: el.start,
        startTagEnd: el.startTagEnd,
        endTagStart: el.endTagStart,
        end: el.end,
        selfClosing: el.selfClosing,
        parentTag: el.parent && el.parent !== sfc.template!.element ? el.parent.tag : null,
        line: lineOf(sfc.text, el.start),
      };
      toElement.set(el, made);
      return made;
    };
    walkElements(sfc.template.children, (el) => {
      const element = elementOf(el);
      parsed.elements.push(element);
      for (const attr of el.attrs) {
        const directive = readDirective(attr);
        if (!directive) continue;
        const kind = blockKindOf(directive.name);
        const node =
          attr.value === null || kind === null || attr.value.trim() === ""
            ? null
            : parseExpression(sfc, kind, grammar, attr.valueStart, attr.valueEnd);
        parsed.directives.push({ node, sfcNode: top, ...directive, value: attr.value, attr, element });
      }
    });
    const visit = (children: readonly TemplateChild[], parent: TemplateElement | null) => {
      for (const child of children) {
        if (child.type === "interpolation") {
          parsed.interpolations.push({
            node: parseExpression(sfc, "expression", grammar, child.exprStart, child.exprEnd),
            sfcNode: top,
            start: child.start,
            end: child.end,
            exprStart: child.exprStart,
            exprEnd: child.exprEnd,
            element: parent ? elementOf(parent) : null,
            line: lineOf(sfc.text, child.start),
          });
        } else if (child.type === "element") visit(child.children, child);
      }
    };
    visit(sfc.template.children, null);
  }
  parsedCache.set(key, parsed);
  return parsed;
}

function parseExpression(sfc: Sfc, kind: BlockKind, grammar: string, start: number, end: number): SgNode | null {
  try {
    return contentOf(parseBlock(kind, grammar, sfc.node, sfc.text, start, end));
  } catch {
    return null;
  }
}

const SHORTHAND: Record<string, string> = { ":": "bind", "@": "on", "#": "slot" };

/** A directive attribute's parts, or null for a plain attribute. */
export function readDirective(
  attr: Pick<TemplateAttr, "name">,
): { name: string; arg: string | null; dynamicArg: boolean; modifiers: string[]; raw: string } | null {
  const raw = attr.name;
  let rest: string;
  let name: string;
  if (raw.startsWith("v-")) {
    const found = /^v-([^:.[]+)/.exec(raw);
    if (!found) return null;
    name = found[1];
    rest = raw.slice(found[0].length);
    if (rest.startsWith(":")) rest = rest.slice(1);
    else if (rest && !rest.startsWith(".")) return null;
  } else if (SHORTHAND[raw[0]]) {
    name = SHORTHAND[raw[0]];
    rest = raw.slice(1);
  } else return null;
  let arg: string | null = null;
  let dynamicArg = false;
  if (rest.startsWith("[")) {
    const close = rest.indexOf("]");
    arg = rest.slice(0, close + 1);
    dynamicArg = true;
    rest = rest.slice(close + 1);
  } else if (rest && !rest.startsWith(".")) {
    const dot = rest.indexOf(".");
    arg = dot < 0 ? rest : rest.slice(0, dot);
    rest = dot < 0 ? "" : rest.slice(dot);
  }
  const modifiers = rest ? rest.slice(1).split(".").filter(Boolean) : [];
  return { name, arg, dynamicArg, modifiers, raw };
}

function blockKindOf(name: string): BlockKind | null {
  if (name === "on") return "statements";
  if (name === "for") return "for";
  if (name === "slot") return "params";
  if (name === "else" || name === "pre" || name === "cloak" || name === "once") return null;
  return "expression";
}

// ---------------------------------------------------------------- reads

/** Every element of a .vue file's template, depth first; `tag` narrows to one tag (as written). */
export function findElements(root: SgNode, tag?: string): Element[] {
  const all = templateOf(root).elements;
  return tag ? all.filter((e) => e.tag === tag) : all;
}

/** Every directive in a .vue file's template; `name` narrows to one (`"model"`, `"on"`). */
export function findDirectives(root: SgNode, name?: string): Directive[] {
  const all = templateOf(root).directives;
  return name ? all.filter((d) => d.name === name) : all;
}

/** Every `{{ }}` in a .vue file's template. */
export function findInterpolations(root: SgNode): Interpolation[] {
  return templateOf(root).interpolations;
}

/** A plain (non-directive) attribute of `element`, by name. */
export function attributeOf(element: Element, name: string): TemplateAttr | null {
  return element.attrs.find((a) => a.name === name) ?? null;
}

/** `element`'s directives. */
export function directivesOf(element: Element): Directive[] {
  return templateOf(element.sfcNode).directives.filter((d) => d.element.start === element.start);
}

/** The attributes of `element` as a map (`{ class: "a", ":key": "i" }`). */
export function attributesOf(element: Element): Record<string, string | true> {
  return attrMap(element.attrs);
}

/**
 * Filters used in the template: each `|` at the top of a `{{ }}` or `v-bind`
 * expression (Vue 2 reads every such `|` as a filter, and `||` as or).
 */
export function findFilterUses(root: SgNode): FilterUse[] {
  const { interpolations, directives } = templateOf(root);
  const uses: FilterUse[] = [];
  const collect = (node: SgNode | null, where: FilterUse["in"]) => {
    let current = node;
    const chain: FilterUse[] = [];
    while (current && current.is("binary_expression") && current.field("operator")?.text() === "|") {
      const right = current.field("right")!;
      const left = current.field("left")!;
      const call = right.is("call_expression") ? right : null;
      const nameNode = call ? call.field("function")! : right;
      chain.unshift({
        node: current,
        name: nameNode.text(),
        nameNode,
        inputNode: left,
        argNodes: call ? (call.field("arguments")?.children().filter((c) => c.isNamed() && !c.is("comment")) ?? []) : [],
        in: where,
        line: 0,
      });
      current = left;
    }
    uses.push(...chain);
  };
  for (const i of interpolations) {
    const before = uses.length;
    collect(i.node, "interpolation");
    for (const use of uses.slice(before)) use.line = i.line;
  }
  for (const d of directives) {
    if (d.name !== "bind") continue;
    const before = uses.length;
    collect(d.node, "bind");
    for (const use of uses.slice(before)) use.line = d.element.line;
  }
  return uses;
}

/**
 * Tags used as components in the template: tags that aren't HTML or SVG
 * elements, and `<component :is>`. Kebab-case and PascalCase both count.
 */
export function findComponentUses(root: SgNode): Element[] {
  return findElements(root).filter((e) => !isNativeTag(e.tag) && !BUILT_IN.has(e.tag));
}

const BUILT_IN = new Set(["template", "slot", "component", "transition", "transition-group", "keep-alive", "Transition", "TransitionGroup", "KeepAlive"]);

const HTML_TAGS = new Set(
  (
    "html,body,base,head,link,meta,style,title,address,article,aside,footer,header,h1,h2,h3,h4,h5,h6,hgroup,nav,section," +
    "div,dd,dl,dt,figcaption,figure,picture,hr,img,li,main,ol,p,pre,ul,a,b,abbr,bdi,bdo,br,cite,code,data,dfn,em,i,kbd,mark,q," +
    "rp,rt,rtc,ruby,s,samp,small,span,strong,sub,sup,time,u,var,wbr,area,audio,map,track,video,embed,object,param,source," +
    "canvas,script,noscript,del,ins,caption,col,colgroup,table,thead,tbody,td,th,tr,button,datalist,fieldset,form,input," +
    "label,legend,meter,optgroup,option,output,progress,select,textarea,details,dialog,menu,menuitem,summary,content," +
    "element,shadow,template,blockquote,iframe,tfoot,search," +
    "svg,animate,circle,clippath,cursor,defs,desc,ellipse,filter,font-face,foreignobject,g,glyph,image,line,marker,mask," +
    "missing-glyph,path,pattern,polygon,polyline,rect,switch,symbol,text,textpath,tspan,use,view,lineargradient,radialgradient,stop"
  ).split(","),
);

export function isNativeTag(tag: string): boolean {
  return HTML_TAGS.has(tag.toLowerCase()) && tag === tag.toLowerCase();
}

// ---------------------------------------------------------------- edits

/** Replaces a directive's or interpolation's expression text (as written in the template). */
export function replaceValue(item: Directive | Interpolation, text: string): ReturnType<typeof spliceEdits> {
  if ("attr" in item) {
    if (item.attr.value === null) throw new Error(`${where(item.element)}: ${item.raw} has no value to replace`);
    return spliceEdits(item.sfcNode, [{ start: item.attr.valueStart, end: item.attr.valueEnd, text: escapeAttr(item.attr, text, sfcOf(item.sfcNode).text) }]);
  }
  // Keep the spaces inside the braces: `{{ a }}` stays `{{ b }}`.
  const fileText = sfcOf(item.sfcNode).text;
  let start = item.exprStart;
  let end = item.exprEnd;
  while (start < end && /\s/.test(fileText[start])) start++;
  while (end > start && /\s/.test(fileText[end - 1])) end--;
  return spliceEdits(item.sfcNode, [{ start, end, text }]);
}

/** Renames an attribute or directive as written (`@click.native` to `@click`). */
export function renameAttribute(element: Element, attr: TemplateAttr, name: string): ReturnType<typeof spliceEdits> {
  return spliceEdits(element.sfcNode, [{ start: attr.nameStart, end: attr.nameEnd, text: name }]);
}

/** Removes an attribute or directive, with the space before it. */
export function removeAttribute(element: Element, attr: TemplateAttr): ReturnType<typeof spliceEdits> {
  return spliceEdits(element.sfcNode, [removeAttrSplice(element, attr)]);
}

/** Adds an attribute (`name="value"`, or a bare `name`) at the end of `element`'s start tag. */
export function addAttribute(element: Element, name: string, value?: string): ReturnType<typeof spliceEdits> {
  return spliceEdits(element.sfcNode, [addAttrSplice(element, name, value)]);
}

export function removeAttrSplice(element: Element, attr: TemplateAttr): Splice {
  const text = sfcOf(element.sfcNode).text;
  let start = attr.start;
  while (start > element.start && /[ \t]/.test(text[start - 1])) start--;
  // Keep the line break when the attribute had its own line.
  if (text[start - 1] === "\n" || text[start - 1] === "\r") {
    let end = attr.end;
    while (/[ \t]/.test(text[end] ?? "")) end++;
    if (text[end] === "\n") return { start, end: end + 1, text: "" };
  }
  return { start, end: attr.end, text: "" };
}

export function addAttrSplice(element: Element, name: string, value?: string): Splice {
  const text = sfcOf(element.sfcNode).text;
  const attribute = value === undefined ? name : `${name}="${value.replace(/"/g, "&quot;")}"`;
  let at = element.startTagEnd - (element.selfClosing ? 2 : 1);
  while (at > element.start && /\s/.test(text[at - 1])) at--;
  const last = element.attrs[element.attrs.length - 1];
  // Attributes on their own lines get a new line too.
  if (last && /\n[ \t]*$/.test(text.slice(element.start, last.start))) {
    const indent = /\n([ \t]*)$/.exec(text.slice(element.start, last.start))![1];
    return { start: at, end: at, text: `\n${indent}${attribute}` };
  }
  return { start: at, end: at, text: ` ${attribute}` };
}

/** Text for an attribute's value, kept inside the attribute's quotes. */
export function escapeAttr(attr: TemplateAttr, text: string, fileText?: string): string {
  const quote = fileText ? fileText[attr.valueStart - 1] : '"';
  if (quote !== '"' && quote !== "'") return text;
  if (!text.includes(quote)) return text;
  const other = quote === '"' ? "'" : '"';
  if (!text.includes(other)) return text.split(quote).join(other);
  return text.split(quote).join(quote === '"' ? "&quot;" : "&#39;");
}

export function where(element: Element): string {
  const file = sfcOf(element.sfcNode).file || "the template";
  return `${file}:${element.line}`;
}

// ---------------------------------------------------------------- slots, v-model, events

/** A slot passed to a component: `v-slot` / `#name`, or Vue 2's `slot` and `slot-scope` attributes. */
export interface SlotUse {
  /** The element that carries the slot: a `<template>` or the component itself. */
  element: Element;
  /** The slot's name (`default` when none). Null when the name is dynamic. */
  name: string | null;
  /** How it is written. `attributes` is the deprecated `slot="x"` / `slot-scope="p"` pair. */
  syntax: "v-slot" | "attributes";
  /** The slot's props: `v-slot`'s parsed parameters, or `slot-scope`'s, or null. */
  propsNode: SgNode | null;
  /** The `slot-scope` (or `scope`) value as written, or `v-slot`'s. */
  props: string | null;
  /** The `slot` attribute, for the attribute syntax. */
  slotAttr: TemplateAttr | null;
  /** The `slot-scope` (or `scope`) attribute, for the attribute syntax. */
  scopeAttr: TemplateAttr | null;
  /** The `v-slot` directive, for that syntax. */
  directive: Directive | null;
  line: number;
}

/** Slots passed to components in the template, in both syntaxes. */
export function findSlotUses(root: SgNode): SlotUse[] {
  const uses: SlotUse[] = [];
  for (const d of findDirectives(root, "slot")) {
    uses.push({
      element: d.element,
      name: d.dynamicArg ? null : (d.arg ?? "default"),
      syntax: "v-slot",
      propsNode: d.node,
      props: d.value,
      slotAttr: null,
      scopeAttr: null,
      directive: d,
      line: d.element.line,
    });
  }
  const sfc = isSfcRoot(root.getRoot().root()) ? sfcOf(root) : null;
  for (const element of findElements(root)) {
    const slotAttr = attributeOf(element, "slot");
    const scopeAttr = attributeOf(element, "slot-scope") ?? attributeOf(element, "scope");
    const boundSlot = element.attrs.find((a) => a.name === ":slot" || a.name === "v-bind:slot") ?? null;
    if (!slotAttr && !scopeAttr && !boundSlot) continue;
    let propsNode: SgNode | null = null;
    if (scopeAttr?.value != null && sfc) {
      try {
        propsNode = contentOf(parseBlock("params", expressionGrammar(sfc), sfc.node, sfc.text, scopeAttr.valueStart, scopeAttr.valueEnd));
      } catch {
        propsNode = null;
      }
    }
    uses.push({
      element,
      name: boundSlot ? null : (typeof slotAttr?.value === "string" ? slotAttr.value : "default"),
      syntax: "attributes",
      propsNode,
      props: scopeAttr?.value ?? null,
      slotAttr: slotAttr ?? boundSlot,
      scopeAttr,
      directive: null,
      line: element.line,
    });
  }
  return uses.sort((a, b) => a.element.start - b.element.start);
}

/** Two-way bindings: `v-model` (with its argument and modifiers) and `:prop.sync`. */
export interface TwoWayBinding {
  directive: Directive;
  /** `model` or `sync`. */
  kind: "model" | "sync";
  /** The bound prop: `v-model`'s argument (null for the default), `.sync`'s prop. */
  prop: string | null;
  /** The bound expression. */
  node: SgNode | null;
  element: Element;
  /** Whether the element is a component (not a native input). */
  onComponent: boolean;
}

export function findTwoWayBindings(root: SgNode): TwoWayBinding[] {
  const out: TwoWayBinding[] = [];
  for (const d of findDirectives(root)) {
    const onComponent = !isNativeTag(d.element.tag) && !BUILT_IN.has(d.element.tag);
    if (d.name === "model") out.push({ directive: d, kind: "model", prop: d.arg, node: d.node, element: d.element, onComponent });
    else if (d.name === "bind" && d.modifiers.includes("sync")) out.push({ directive: d, kind: "sync", prop: d.arg, node: d.node, element: d.element, onComponent });
  }
  return out;
}

/** `v-on` listeners, with the event, its modifiers and whether it is on a component. */
export interface Listener {
  directive: Directive;
  event: string | null;
  modifiers: string[];
  /** The handler: statements, an expression or a function. */
  node: SgNode | null;
  element: Element;
  onComponent: boolean;
}

export function findListeners(root: SgNode, event?: string): Listener[] {
  return findDirectives(root, "on")
    .filter((d) => !event || d.arg === event)
    .map((d) => ({
      directive: d,
      event: d.arg,
      modifiers: d.modifiers,
      node: d.node,
      element: d.element,
      onComponent: !isNativeTag(d.element.tag) && !BUILT_IN.has(d.element.tag),
    }));
}

/** The element that holds `element`, or null at the template's top. */
export function parentOf(element: Element): Element | null {
  let best: Element | null = null;
  for (const e of findElements(element.sfcNode)) {
    if (e.start < element.start && element.end <= e.end && (!best || e.start > best.start)) best = e;
  }
  return best;
}

/** Template splices to file edits (several changes to one .vue file in one commit). */
export function templateEdits(root: SgNode, splices: readonly Splice[]): ReturnType<typeof spliceEdits> {
  return spliceEdits(root, splices);
}

