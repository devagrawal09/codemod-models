// .vue templates: directives with their parsed expressions, and interpolations.

import type { SgNode } from "codemod/ast-grep";

import {
  attrMap,
  contentOf,
  expressionGrammar,
  isSfcRoot,
  lineOf,
  parseBlock,
  sfcOf,
  walkElements,
  type BlockKind,
  type Sfc,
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

interface Parsed {
  elements: Element[];
  directives: Directive[];
  interpolations: Interpolation[];
}

const parsedCache = new Map<string, Parsed>();

/** The template's elements, directives and interpolations, parsed once per file text. */
export function templateOf(root: SgNode): Parsed {
  const top = root.getRoot().root();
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
