// The implicit ARIA role of a DOM element, as `*ByRole` queries see it, and
// the elements of a JSX tree that carry a test id.

import type { SgNode } from "codemod/ast-grep";
import { named, stringValue, walk } from "./ast.ts";

const INPUT_ROLES: Record<string, string> = {
  button: "button", submit: "button", reset: "button", image: "button", checkbox: "checkbox", radio: "radio", range: "slider",
  number: "spinbutton", search: "searchbox", text: "textbox", email: "textbox", tel: "textbox", url: "textbox",
};

const TAG_ROLES: Record<string, string> = {
  button: "button", h1: "heading", h2: "heading", h3: "heading", h4: "heading", h5: "heading", h6: "heading", textarea: "textbox",
  ul: "list", ol: "list", menu: "list", li: "listitem", nav: "navigation", main: "main", table: "table", tr: "row", td: "cell", th: "columnheader",
  dialog: "dialog", article: "article", aside: "complementary", footer: "contentinfo", header: "banner", hr: "separator", progress: "progressbar",
  option: "option", fieldset: "group", output: "status", meter: "meter", dl: "list", dt: "term", dd: "definition", tbody: "rowgroup", thead: "rowgroup",
  tfoot: "rowgroup", details: "group", figure: "figure",
};

/**
 * The role `getByRole` matches an element by: its `role` attribute, else
 * the implicit role of its tag and attributes. Null when it has none (`div`,
 * `span`, `a` without `href`, `img` with `alt=""`). Attribute values are
 * strings, or `true` for a bare attribute.
 */
export function roleOf(tag: string, attributes: Record<string, string | true>): string | null {
  const explicit = attributes.role;
  if (typeof explicit === "string" && explicit.trim()) return explicit.trim().split(/\s+/)[0];
  switch (tag) {
    case "a":
    case "area":
      return attributes.href !== undefined ? "link" : null;
    case "img":
      return attributes.alt === "" ? "presentation" : "img";
    case "input": {
      const type = typeof attributes.type === "string" ? attributes.type.toLowerCase() : "text";
      if (type === "hidden") return null;
      if ((type === "text" || type === "search" || type === "email" || type === "tel" || type === "url") && attributes.list !== undefined) return "combobox";
      return INPUT_ROLES[type] ?? "textbox";
    }
    case "select":
      return attributes.multiple !== undefined || (typeof attributes.size === "string" && Number(attributes.size) > 1) ? "listbox" : "combobox";
    case "section":
      return attributes["aria-label"] !== undefined || attributes["aria-labelledby"] !== undefined ? "region" : null;
    case "form":
      return attributes["aria-label"] !== undefined || attributes["aria-labelledby"] !== undefined || attributes.name !== undefined ? "form" : null;
    default:
      return TAG_ROLES[tag] ?? null;
  }
}

/** A JSX element's attributes: string values, `true` for bare attributes, null for expressions. */
export function jsxAttributes(opening: SgNode): Record<string, string | true | null> {
  const out: Record<string, string | true | null> = Object.create(null);
  for (const attr of named(opening).filter((n) => n.kind() === "jsx_attribute")) {
    const [nameNode, value] = named(attr);
    const name = nameNode?.text() ?? "";
    if (!value) out[name] = true;
    else if (value.kind() === "string") out[name] = stringValue(value) ?? value.text().slice(1, -1);
    else if (value.kind() === "jsx_expression") out[name] = stringValue(named(value)[0]);
    else out[name] = null;
  }
  return out;
}

/** An element of a JSX tree that carries `data-testid`. */
export interface TestIdElement {
  node: SgNode;
  tag: string;
  testId: string;
  /** Its role, when it is a DOM element whose attributes are all literal; null otherwise. */
  role: string | null;
  /** Its accessible name when it is plain: an `aria-label`, or the element's only text child. */
  name: string | null;
}

/** The DOM elements in `root`'s JSX that carry a literal `data-testid`. */
export function findTestIdElementsIn(root: SgNode): TestIdElement[] {
  const out: TestIdElement[] = [];
  for (const opening of walk(root).filter((n) => n.kind() === "jsx_opening_element" || n.kind() === "jsx_self_closing_element")) {
    const tag = opening.field("name")?.text() ?? "";
    if (!/^[a-z][a-z0-9]*$/.test(tag)) continue;
    const attrs = jsxAttributes(opening);
    const testId = attrs["data-testid"];
    if (typeof testId !== "string") continue;
    const literal = Object.values(attrs).every((v) => v !== null) && !named(opening).some((n) => n.kind() === "jsx_expression");
    const role = literal ? roleOf(tag, attrs as Record<string, string | true>) : null;
    let name: string | null = typeof attrs["aria-label"] === "string" ? attrs["aria-label"] : null;
    const element = opening.parent();
    if (!name && opening.kind() === "jsx_opening_element" && element?.kind() === "jsx_element") {
      const children = named(element).filter((c) => c.kind() !== "jsx_opening_element" && c.kind() !== "jsx_closing_element");
      if (children.length === 1 && children[0].kind() === "jsx_text" && children[0].text().trim()) name = children[0].text().trim().replace(/\s+/g, " ");
    }
    out.push({ node: opening, tag, testId, role, name });
  }
  return out;
}
