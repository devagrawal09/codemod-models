// Edits that write Jest: `@jest/globals` imports, and focus and skip markers.

import type { SgNode } from "codemod/ast-grep";
import { insertBefore, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { named, stringValue, topLevel } from "./ast.ts";
import { findImportsIn, importStatements, MODULE } from "./bindings.ts";
import type { TestCall } from "./tests.ts";

/** Import `names` from `@jest/globals` in `node`'s file: into its named import, else a new statement first. */
export function ensureImportsIn(node: SgNode, names: string[]): CommitChange[] {
  const have = new Set(findImportsIn(node).filter((i) => !i.typeOnly).map((i) => i.name));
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
  return [replace(root, root.text() + text + "\n")];
}

const UNFOCUSED: Record<string, string> = { fit: "it", fdescribe: "describe" };
const UNSKIPPED: Record<string, string> = { xit: "it", xtest: "test", xdescribe: "describe" };

/** Drop `.only` (or `fit` to `it`, `fdescribe` to `describe`). Only through the export's own name: an aliased `fit` throws. */
export function unfocusIn(call: TestCall): CommitChange[] {
  return dropMarker(call, "only", UNFOCUSED);
}

/** Drop `.skip` (or `xit` to `it`, `xtest` to `test`, `xdescribe` to `describe`). `.todo` stays: it has no body to run. */
export function unskipIn(call: TestCall): CommitChange[] {
  return dropMarker(call, "skip", UNSKIPPED);
}

function dropMarker(call: TestCall, modifier: string, renames: Record<string, string>): CommitChange[] {
  if (renames[call.api]) {
    if (call.apiNode.text() !== call.api) throw new Error(`jest: ${call.api} is imported under another name (${call.apiNode.text()})`);
    return [replace(call.apiNode, renames[call.api])];
  }
  if (!call.modifiers.includes(modifier)) return [];
  const callee = call.tableNodes.length ? call.calleeNode.field("function")! : call.calleeNode;
  const chain = callee.text().replace(/\s+/g, "");
  const parts = chain.split(".");
  const kept = [parts[0], ...parts.slice(1).filter((p) => p !== modifier)].join(".");
  return [replace(callee, kept)];
}
