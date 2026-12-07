import type { SgNode } from "codemod/ast-grep";

const TEST_DIRECTORIES = ["test", "tests", "__tests__", "spec", "specs", "__specs__", "test-d", "type-tests"];
// Include declaration/type-check test naming conventions outside ordinary test directories.
const TEST_NAME_MARKERS = [".test.", ".spec.", ".test-d.", "-tests."];

export const TEST_SCRIPT_GLOBS = [
  ...TEST_DIRECTORIES.map((name) => `**/${name}/**`),
  ...TEST_NAME_MARKERS.map((marker) => `**/*${marker}*`),
];

/** Test source by naming convention, independent of whether the semantic pass scans it. */
export function isTestPath(path: string): boolean {
  const parts = path.split(/[\\/]/);
  const name = parts.pop()!;
  return parts.some((part) => TEST_DIRECTORIES.includes(part))
    || TEST_NAME_MARKERS.some((marker) => name.includes(marker))
    || /^(?:test_.*|.*_test)\.py$/.test(name);
}

const testAttribute = (text: string): boolean => /^#!?\[\s*(?:test|cfg\s*\(\s*test\s*\))\s*\]$/.test(text);

/** Rust attributes are siblings of the marked item; inner attributes mark the containing scope. */
export function isRustTestContext(node: SgNode): boolean {
  for (const item of [node, ...node.ancestors()]) {
    for (let prev = item.prev(); prev; prev = prev.prev()) {
      const kind = String(prev.kind());
      if (kind === "line_comment" || kind === "block_comment") continue;
      if (kind !== "attribute_item") break;
      if (testAttribute(prev.text())) return true;
    }
    if (item.kind() === "source_file" || item.kind() === "declaration_list") {
      if (item.children().some((child) => child.kind() === "inner_attribute_item" && testAttribute(child.text()))) return true;
    }
  }
  return false;
}

/** The first token of a plain `assert!(call(..).is_ok())` or `.is_err()` in Rust test code. */
export function rustAssertOperand(macro: SgNode): SgNode | undefined {
  if (macro.kind() !== "macro_invocation" || macro.field("macro")?.text() !== "assert" || !isRustTestContext(macro)) return;
  const tokens = macro.children().find((child) => child.kind() === "token_tree")?.children();
  if (tokens?.length !== 7 || tokens[0]?.text() !== "(" || tokens[1]?.kind() !== "identifier"
      || tokens[2]?.kind() !== "token_tree" || !tokens[2]?.text().startsWith("(")
      || tokens[3]?.text() !== "." || !["is_ok", "is_err"].includes(tokens[4]?.text() ?? "")
      || tokens[5]?.text() !== "()" || tokens[6]?.text() !== ")") return;
  return tokens[1];
}
