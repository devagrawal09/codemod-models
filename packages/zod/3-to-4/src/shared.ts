import type { SgNode } from "codemod/ast-grep";
import { ensureImport } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";

export function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

export function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

/** `src/user.ts:12`. */
export function at(node: SgNode): string {
  return `${node.getRoot().relativeFilename()}:${node.range().start.line + 1}`;
}

/** A string literal like `like`: same quote. */
export function quoted(like: SgNode, text: string): string {
  const quote = like.text()[0] === "'" ? "'" : '"';
  return `${quote}${text}${quote}`;
}

/** `z` in `z.object`, or null for a factory imported by name. */
export function namespaceOfCallee(callee: SgNode): string | null {
  return callee.is("member_expression") ? callee.field("object")?.text() ?? null : null;
}

/** The file's name for the Zod namespace (`z`), importing it from `zod` when there is none. */
export function namespaceIn(node: SgNode): { name: string; edit: CommitChange | null } {
  const root = node.getRoot().root();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    const specifier = source ? unquote(source.text()) : "";
    if (specifier !== "zod" && specifier !== "zod/v3" && specifier !== "zod/v4") continue;
    if (statement.text().startsWith("import type")) continue;
    const namespace = statement.find({ rule: { kind: "namespace_import" } });
    if (namespace) return { name: namedChildren(namespace)[0]!.text(), edit: null };
    for (const s of statement.findAll({ rule: { kind: "import_specifier" } })) {
      if (s.field("name")?.text() === "z" && !s.text().startsWith("type ")) return { name: (s.field("alias") ?? s.field("name"))!.text(), edit: null };
    }
    const clause = statement.find({ rule: { kind: "import_clause" } });
    const defaultName = clause ? namedChildren(clause).find((c) => c.is("identifier")) : null;
    if (defaultName) return { name: defaultName.text(), edit: null };
  }
  return ensureImport(node, { from: "zod", name: "z" });
}

/** Edits once each (helpers may reach the same node through two records). */
export function dedupe(edits: CommitChange[]): CommitChange[] {
  const seen = new Set<string>();
  return edits.filter((edit) => {
    const key = JSON.stringify(edit);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

/** True when `inner` lies inside `outer`'s range. */
export function within(inner: SgNode, outer: SgNode): boolean {
  const a = inner.range();
  const b = outer.range();
  return a.start.index >= b.start.index && a.end.index <= b.end.index;
}

/** A Zod 3 use the migration leaves for a person. */
export interface ManualStep {
  node: SgNode;
  /** What it is: `.deepPartial()`, `errorMap`, `ZodEffects`... */
  api: string;
  /** Why it isn't rewritten, and what to do. */
  reason: string;
}
