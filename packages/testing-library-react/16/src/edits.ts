// Edits and builders that write Testing Library: imports (ESM or CommonJS),
// renders, queries, events and container reads, as source text.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { named, stringValue, topLevel } from "./ast.ts";
import { findImportsIn, REACT } from "./bindings.ts";
import { QUERY_TYPES, VARIANTS, type QueryType, type Variant } from "./queries.ts";

/** A name to import: `"render"`, or `{ name: "render", as: "rtlRender" }`. */
export type ImportName = string | { name: string; as: string };

export interface ImportOptions {
  /** The module (default `@testing-library/react`). */
  module?: string;
  /** `import { ... } from` (default) or `const { ... } = require(...)`. */
  style?: "import" | "require";
}

const nameOf = (n: ImportName): string => (typeof n === "string" ? n : n.name);
const localOf = (n: ImportName): string => (typeof n === "string" ? n : n.as);

/** `import { render as rtlRender } from "@testing-library/react";` or `const { render: rtlRender } = require("@testing-library/react");`. */
export function importText(names: ImportName[], options: ImportOptions = {}): string {
  const module = JSON.stringify(options.module ?? REACT);
  if (options.style === "require")
    return `const { ${names.map((n) => (nameOf(n) === localOf(n) ? nameOf(n) : `${nameOf(n)}: ${localOf(n)}`)).join(", ")} } = require(${module});`;
  return `import { ${names.map((n) => (nameOf(n) === localOf(n) ? nameOf(n) : `${nameOf(n)} as ${localOf(n)}`)).join(", ")} } from ${module};`;
}

/**
 * Import `names` in `node`'s file: into its existing named import of the
 * module (ESM), else a new statement before the first statement (after a
 * hashbang and directives). Names already imported under the same local
 * name are left alone.
 */
export function ensureImportsIn(node: SgNode, names: ImportName[], options: ImportOptions = {}): CommitChange[] {
  const module = options.module ?? REACT;
  const have = new Set(findImportsIn(node).filter((i) => i.module === module && !i.typeOnly).map((i) => `${i.name} as ${i.local}`));
  const missing = names.filter((n, i) => {
    const key = `${nameOf(n)} as ${localOf(n)}`;
    return !have.has(key) && names.findIndex((m) => `${nameOf(m)} as ${localOf(m)}` === key) === i;
  });
  if (!missing.length) return [];
  if (options.style !== "require") {
    const statement = topLevel(node).find(
      (s) => s.kind() === "import_statement" && stringValue(s.field("source")) === module && !s.children().some((c) => c.kind() === "type") && s.find({ rule: { kind: "named_imports" } }),
    );
    if (statement) {
      const group = statement.find({ rule: { kind: "named_imports" } })!;
      const specs = named(group);
      const list = missing.map((n) => (nameOf(n) === localOf(n) ? nameOf(n) : `${nameOf(n)} as ${localOf(n)}`)).join(", ");
      // insertAfter/insertBefore don't take a one-specifier group as a list.
      if (specs.length) return [replace(specs.at(-1)!, `${specs.at(-1)!.text()}, ${list}`)];
      return [replace(group, `{ ${list} }`)];
    }
  }
  const text = importText(missing, options);
  const first = topLevel(node).find((s) => s.kind() !== "hash_bang_line" && !(s.kind() === "expression_statement" && stringValue(named(s)[0]) !== null));
  if (first) return [insertBefore(first, text)];
  const root = node.getRoot().root();
  return [replace(root, root.text() + (root.text() && !root.text().endsWith("\n") ? "\n" : "") + text + "\n")];
}

/** `render(<App />)`, `render(<App />, { wrapper })`. */
export function renderText(elementText: string, options: { render?: string; optionsText?: string } = {}): string {
  return `${options.render ?? "render"}(${elementText}${options.optionsText ? `, ${options.optionsText}` : ""})`;
}

export interface QuerySpec {
  variant: Variant;
  by: QueryType;
  /** The role, text, label or test id: a string (quoted for you) or `{ code }` (a RegExp, a variable). */
  matcher: string | { code: string };
  /** Options as source text: `{ name: "Save" }`. */
  optionsText?: string;
  /** What the query is called on: `screen` (default), a render result's name, or `within(el)` as text. */
  on?: string;
}

/** `screen.getByRole("button", { name: "Save" })`. */
export function queryText(spec: QuerySpec): string {
  if (!VARIANTS.includes(spec.variant)) throw new Error(`testing-library-react: unknown query variant ${spec.variant}`);
  if (!QUERY_TYPES.includes(spec.by)) throw new Error(`testing-library-react: unknown query type ${spec.by}`);
  const matcher = typeof spec.matcher === "string" ? JSON.stringify(spec.matcher) : spec.matcher.code;
  return `${spec.on ?? "screen"}.${spec.variant}By${spec.by}(${matcher}${spec.optionsText ? `, ${spec.optionsText}` : ""})`;
}

/** `fireEvent.click(target)`, `fireEvent.change(target, { target: { value: "x" } })`. */
export function fireEventText(event: string, targetText: string, initText?: string, options: { fireEvent?: string } = {}): string {
  if (!/^[A-Za-z]+$/.test(event)) throw new Error(`testing-library-react: not an event name: ${event}`);
  return `${options.fireEvent ?? "fireEvent"}.${event}(${targetText}${initText ? `, ${initText}` : ""})`;
}

/** `await user.click(target)`, `await user.type(target, "hello")`. */
export function userEventText(method: string, targetText: string, argTexts: string[] = [], options: { user?: string; await?: boolean } = {}): string {
  const call = `${options.user ?? "user"}.${method}(${[targetText, ...argTexts].join(", ")})`;
  return options.await === false ? call : `await ${call}`;
}

/** `view.container.querySelectorAll("button.primary")`. */
export function containerQueryText(resultText: string, selector: string, options: { all?: boolean } = {}): string {
  return `${resultText}.container.${options.all ? "querySelectorAll" : "querySelector"}(${JSON.stringify(selector)})`;
}
