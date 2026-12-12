// Enzyme selectors, parsed: CSS strings (with Enzyme's prop-valued
// attributes and capitalized display names), component constructors, and
// object property selectors.

import type { SgNode } from "codemod/ast-grep";
import { objectEntries, stringValue, unwrap } from "./ast.ts";

/** `[name]`, `[name="v"]`, `[count=3]`: Enzyme matches attributes against props. */
export interface AttributeSelector {
  name: string;
  /** `=`, `~=`, `|=`, `^=`, `$=`, `*=`, or null for presence. */
  op: string | null;
  value: string | null;
  /** How the value was written: quoted, a bare word, a number or a boolean (Enzyme compares the prop to the number or boolean). */
  valueKind: "string" | "identifier" | "number" | "boolean" | null;
  text: string;
}

/** One compound selector: `button.primary#save[type="submit"]:not(.x)`. */
export interface CompoundSelector {
  /** The type: `button`, `Foo` (a display name), `*`; null when there is none. */
  type: string | null;
  /** The type is a display name (capitalized, or dotted like `Foo.Bar`), which matches components, not DOM elements. */
  component: boolean;
  ids: string[];
  classes: string[];
  attributes: AttributeSelector[];
  /** Pseudo-classes as written: `:not(.x)`, `:first-child`. */
  pseudos: string[];
  text: string;
}

export type Selector =
  | {
      kind: "css";
      /** The selector string. */
      text: string;
      node: SgNode;
      compounds: CompoundSelector[];
      /** The combinators between compounds: " ", ">", "+", "~". */
      combinators: string[];
      /** Some compound is a display name. */
      matchesComponents: boolean;
      /**
       * The selector means the same as a DOM `querySelectorAll` selector over
       * the rendered HTML: no display names, attribute values quoted or bare
       * words (not numbers or booleans Enzyme compares to props), and no
       * pseudo-classes. Classes, ids and attributes still match composite
       * elements' props under `mount`, so a host-only count needs a host type.
       */
      domEquivalent: boolean;
    }
  | { kind: "component"; node: SgNode; /** The constructor as written: `Button`, `UI.Button`. */ name: string }
  | { kind: "props"; node: SgNode; /** The prop names and value nodes, when the object is literal. */ entries: { key: string; value: SgNode }[] | null }
  | { kind: "unknown"; node: SgNode; text: string; reason: string };

class ParseError extends Error {}

function parseCss(source: string): { compounds: CompoundSelector[]; combinators: string[] } {
  let i = 0;
  const peek = () => source[i] ?? "";
  const ident = (): string => {
    const m = /^-?[A-Za-z_][\w-]*/.exec(source.slice(i));
    if (!m) throw new ParseError(`expected a name at ${i}`);
    i += m[0].length;
    return m[0];
  };
  const ws = () => {
    const start = i;
    while (/\s/.test(peek())) i++;
    return i > start;
  };
  const compounds: CompoundSelector[] = [];
  const combinators: string[] = [];
  ws();
  for (;;) {
    const start = i;
    const compound: CompoundSelector = { type: null, component: false, ids: [], classes: [], attributes: [], pseudos: [], text: "" };
    if (peek() === "*") {
      compound.type = "*";
      i++;
    } else if (/[A-Za-z_]/.test(peek())) {
      let type = ident();
      while (peek() === "." && /[A-Z]/.test(source[i + 1] ?? "")) {
        i++;
        type += "." + ident();
      }
      compound.type = type;
      compound.component = /^[A-Z]/.test(type) || type.includes(".");
    }
    for (;;) {
      const c = peek();
      if (c === ".") {
        i++;
        compound.classes.push(ident());
      } else if (c === "#") {
        i++;
        compound.ids.push(ident());
      } else if (c === "[") {
        const open = i;
        i++;
        ws();
        const name = ident();
        ws();
        const attr: AttributeSelector = { name, op: null, value: null, valueKind: null, text: "" };
        const op = /^[~|^$*]?=/.exec(source.slice(i));
        if (op) {
          attr.op = op[0];
          i += op[0].length;
          ws();
          const q = peek();
          if (q === '"' || q === "'") {
            const end = source.indexOf(q, i + 1);
            if (end < 0 || source.slice(i + 1, end).includes("\\")) throw new ParseError("unterminated or escaped string");
            attr.value = source.slice(i + 1, end);
            attr.valueKind = "string";
            i = end + 1;
          } else {
            const m = /^[^\]\s]+/.exec(source.slice(i));
            if (!m) throw new ParseError("expected an attribute value");
            attr.value = m[0];
            attr.valueKind = /^-?\d+(\.\d+)?$/.test(m[0]) ? "number" : m[0] === "true" || m[0] === "false" ? "boolean" : /^-?[A-Za-z_][\w-]*$/.test(m[0]) ? "identifier" : null;
            if (!attr.valueKind) throw new ParseError(`unsupported attribute value ${m[0]}`);
            i += m[0].length;
          }
          ws();
        }
        if (peek() !== "]") throw new ParseError("expected ]");
        i++;
        attr.text = source.slice(open, i);
        compound.attributes.push(attr);
      } else if (c === ":") {
        const open = i;
        i++;
        if (peek() === ":") i++;
        ident();
        if (peek() === "(") {
          let depth = 0;
          for (; i < source.length; i++) {
            if (source[i] === "(") depth++;
            else if (source[i] === ")" && --depth === 0) break;
          }
          if (depth !== 0) throw new ParseError("unbalanced (");
          i++;
        }
        compound.pseudos.push(source.slice(open, i));
      } else break;
    }
    compound.text = source.slice(start, i);
    if (!compound.text) throw new ParseError(`unexpected ${JSON.stringify(peek())} at ${i}`);
    compounds.push(compound);
    const spaced = ws();
    if (i >= source.length) break;
    if (/[>+~]/.test(peek())) {
      combinators.push(peek());
      i++;
      ws();
    } else if (spaced) combinators.push(" ");
    else throw new ParseError(`unexpected ${JSON.stringify(peek())} at ${i}`);
  }
  return { compounds, combinators };
}

/** A selector string, parsed. */
export function parseSelectorText(text: string, node: SgNode): Selector {
  if (text.includes(",")) return { kind: "unknown", node, text, reason: "selector lists aren't read" };
  try {
    const { compounds, combinators } = parseCss(text);
    const matchesComponents = compounds.some((c) => c.component);
    const domEquivalent = !matchesComponents && compounds.every((c) => !c.pseudos.length && c.attributes.every((a) => a.valueKind !== "number" && a.valueKind !== "boolean"));
    return { kind: "css", text, node, compounds, combinators, matchesComponents, domEquivalent };
  } catch (e) {
    if (!(e instanceof ParseError)) throw e;
    return { kind: "unknown", node, text, reason: e.message };
  }
}

/**
 * A selector argument, parsed: a string (CSS with Enzyme's extensions), a
 * component (an identifier or member expression naming a constructor), or a
 * props object. Template strings with substitutions and other expressions
 * are `unknown`.
 */
export function parseSelector(node: SgNode): Selector {
  const n = unwrap(node) ?? node;
  const text = stringValue(n);
  if (text !== null) return parseSelectorText(text, n);
  if (n.kind() === "identifier" || (n.kind() === "member_expression" && /^[\w$.]+$/.test(n.text())))
    return { kind: "component", node: n, name: n.text() };
  if (n.kind() === "object") return { kind: "props", node: n, entries: objectEntries(n)?.map((e) => ({ key: e.key, value: e.value })) ?? null };
  return { kind: "unknown", node: n, text: n.text(), reason: "not a literal selector" };
}

/** Whether every compound of a CSS selector has a lowercase host type (`button.primary`, `ul > li`), so it can't match a component. */
export function isHostTypeOnly(selector: Selector): boolean {
  return selector.kind === "css" && selector.compounds.every((c) => !!c.type && !c.component && c.type !== "*");
}
