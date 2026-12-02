import type { Edit, SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { pydantic as pydantic1 } from "@codemod-models/pydantic-1";

export type Pydantic1 = ReturnType<typeof pydantic1>;

/** A Pydantic 1 use the migration leaves for a person, with what to do. */
export interface ManualStep {
  node: SgNode;
  /** What it is: `ErrorWrapper`, `__root__`, `constr(regex)`... */
  api: string;
  reason: string;
}

/** What one file's passes share: the model, the edits and manual steps so far, and the imports they need. */
export interface Context {
  root: SgNode;
  model: Pydantic1;
  edits: Edit[];
  manual: ManualStep[];
  /** Imports the edits use, by module: `pydantic_core` → `PydanticCustomError`. */
  needed: Map<string, Set<string>>;
  /** Imported names (by local name) that the edits leave unused, so their import goes. */
  dropped: Set<string>;
  /** Whether the file uses `BaseSettings`, which moves to pydantic-settings. */
  settings: boolean;
}

export function newContext(root: SgNode, model: Pydantic1): Context {
  return { root, model, edits: [], manual: [], needed: new Map(), dropped: new Set(), settings: false };
}

/** Ask for `name` from `module`; the imports pass adds it. Returns the name to use. */
export function need(context: Context, module: string, name: string): string {
  for (const statement of context.model.findImports(context.root)) {
    if (statement.kind !== "from") continue;
    if (statement.module !== module && !(module === "pydantic" && /^pydantic\.(fields|main|types|networks|config)$/.test(statement.module))) continue;
    const found = statement.names.find((n) => n.name === name);
    if (found) return found.local;
  }
  if (!context.needed.has(module)) context.needed.set(module, new Set());
  context.needed.get(module)?.add(name);
  return name;
}

export function manual(context: Context, node: SgNode, api: string, reason: string): void {
  context.manual.push({ node, api, reason });
}

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

export function strip(node: SgNode | null | undefined): SgNode | null {
  let current = node ?? null;
  while (current?.is("parenthesized_expression")) current = namedChildren(current)[0] ?? null;
  return current;
}

/**
 * Add `text` as the last item of an argument list: `insertAfter` adds a
 * line, not an item, so the closing token takes it.
 */
export function appendItem(list: SgNode, text: string): Edit {
  const tokens = list.children();
  const close = tokens.at(-1) as SgNode;
  const before = tokens.at(-2);
  const empty = !namedChildren(list).length;
  const separator = empty ? "" : before?.text() === "," ? " " : ", ";
  return replace(close, `${separator}${text}${close.text()}`);
}

export function sameNode(a: SgNode | null | undefined, b: SgNode | null | undefined): boolean {
  return !!a && !!b && a.range().start.index === b.range().start.index && a.range().end.index === b.range().end.index;
}
