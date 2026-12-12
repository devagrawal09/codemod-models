// Edits that write Mocha: `mocha` imports, and focus and skip markers.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { named, stringValue, topLevel } from "./ast.ts";
import { findImportsIn, importStatements, MODULE } from "./bindings.ts";
import type { TestCall } from "./tests.ts";

/** Import `names` from `mocha` in `node`'s file: into its named import (after its names), else a new statement first. */
export function ensureImportsIn(node: SgNode, names: string[]): CommitChange[] {
  const have = new Set(findImportsIn(node).filter((i) => i.kind === "import" && !i.typeOnly).map((i) => i.name));
  const missing = names.filter((n, i) => !have.has(n) && names.indexOf(n) === i);
  if (!missing.length) return [];
  const statement = importStatements(node).find((s) => !s.children().some((c) => c.kind() === "type") && s.find({ rule: { kind: "named_imports" } }));
  if (statement) {
    const group = statement.find({ rule: { kind: "named_imports" } })!;
    const specs = named(group);
    if (specs.length) return [replace(specs.at(-1)!, `${specs.at(-1)!.text()}, ${missing.join(", ")}`)];
    return [replace(group, `{ ${missing.join(", ")} }`)];
  }
  const text = `import { ${missing.join(", ")} } from "${MODULE}";`;
  const first = topLevel(node).find((s) => s.kind() !== "hash_bang_line" && !(s.kind() === "expression_statement" && stringValue(named(s)[0]) !== null));
  if (first) return [insertBefore(first, text)];
  const root = node.getRoot().root();
  return [replace(root, root.text() + (root.text() && !root.text().endsWith("\n") ? "\n" : "") + text + "\n")];
}

const UNSKIPPED: Record<string, string> = { xit: "it", xspecify: "specify", xdescribe: "describe", xcontext: "context" };

/** Drop `.only`. */
export function unfocusIn(call: TestCall): CommitChange[] {
  if (!call.modifiers.includes("only")) return [];
  return [replace(call.calleeNode, call.apiNode.text())];
}

/** Drop `.skip`, or `xit` to `it`, `xdescribe` to `describe`... Only through the export's own name: an aliased `xit` throws. A pending test (no callback) stays. */
export function unskipIn(call: TestCall): CommitChange[] {
  if (UNSKIPPED[call.api]) {
    if (call.apiNode.text() !== call.api) throw new Error(`mocha: ${call.api} is imported under another name (${call.apiNode.text()})`);
    return [replace(call.apiNode, UNSKIPPED[call.api])];
  }
  if (!call.modifiers.includes("skip")) return [];
  return [replace(call.calleeNode, call.apiNode.text())];
}
