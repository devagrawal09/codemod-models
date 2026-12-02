import { code, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { propertyOf } from "./syntax.ts";

type Edit = { startPos: number; endPos: number; insertedText: string };

/**
 * Text inserted at byte `index` of `node`'s file, as an edit that doesn't
 * cover `node` (so edits inside it still apply): `insertAfter()` treats an
 * object property as a statement.
 */
export function insertAt(node: SgNode, index: number, text: string): CommitChange {
  const edit = node.replace(node.text()) as unknown as Edit;
  edit.startPos = index;
  edit.endPos = index;
  edit.insertedText = text;
  return edit as unknown as CommitChange;
}

/** Sets property `name` of an object literal to `value` (code): replaces it, or adds it after the last property, on its own line in a multiline object. */
export function setProperty(object: SgNode, name: string, value: string): CommitChange[] {
  const existing = propertyOf(object, name);
  if (existing?.kind() === "pair") return [replace(existing.field("value")!, code(value))];
  if (existing) return [replace(existing, `${name}: ${value}`)];
  const last = object.children().filter((c) => c.isNamed() && c.kind() !== "comment").at(-1);
  if (!last) return [replace(object, code(`{ ${name}: ${value} }`))];
  if (!object.text().includes("\n")) return [insertAt(last, last.range().end.index, `, ${name}: ${value}`)];
  const indent = " ".repeat(last.range().start.column);
  const property = `${name}: ${value.replaceAll("\n", `\n${indent}`)}`;
  const comma = last.next();
  if (comma?.text() === ",") return [insertAt(comma, comma.range().end.index, `\n${indent}${property},`)];
  return [insertAt(last, last.range().end.index, `,\n${indent}${property}`)];
}
