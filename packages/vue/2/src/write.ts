// Edits for Vue files. A .vue file's scripts and template expressions are
// parsed on their own, so edits on their nodes are lifted to the file before
// commitChanges() takes them; every helper here returns edits on the file.

import type { Edit, SgNode } from "codemod/ast-grep";
import { code, insertAfter, insertBefore, remove, replace, type Value } from "codemod/ast-edit";

import { at, entriesOf } from "./bindings.ts";
import type { Component, ComponentOption } from "./components.ts";
import { blockOf, byteToIndex, liftEdits, spliceEdits, type Splice } from "./sfc.ts";

/**
 * Edits made with `codemod/ast-edit` (or `node.replace()`) on nodes of a
 * .vue file's blocks, as edits on the file. Edits on a .js or .ts file pass
 * through. `node` is any node of the block the edits were made in.
 */
export function lift(node: SgNode, edits: readonly (Edit | null | undefined)[]): Edit[] {
  const list = edits.filter((e): e is Edit => !!e);
  if (!list.length) return [];
  if (!blockOf(node)) return list;
  return liftEdits(list.map((edit) => ({ node, edit })));
}

/**
 * Several helpers' edits to one file as edits that commit together. Each
 * helper replaces the smallest part of the .vue file's tree that holds its
 * change, so two of them can cover the same part; this cuts each edit down
 * to what it changes and splices them again. Throws when two changes overlap.
 */
export function combineEdits(root: SgNode, edits: readonly Edit[]): Edit[] {
  const top = root.getRoot().root();
  const text = top.getRoot().source();
  const splices: Splice[] = [];
  for (const edit of edits) {
    const start = byteToIndex(text, edit.startPos);
    const end = byteToIndex(text, edit.endPos);
    const old = text.slice(start, end);
    const next = edit.insertedText;
    let a = 0;
    while (a < old.length && a < next.length && old[a] === next[a]) a++;
    let b = 0;
    while (b < old.length - a && b < next.length - a && old[old.length - 1 - b] === next[next.length - 1 - b]) b++;
    if (a === old.length && a === next.length) continue;
    splices.push({ start: start + a, end: end - b, text: next.slice(a, next.length - b) });
  }
  return spliceEdits(top, splices, "change");
}

/** Renames an option's key (`beforeDestroy` to `beforeUnmount`), keeping its value. */
export function renameOption(option: ComponentOption, name: string): Edit[] {
  const entry = option.node;
  const keyText = /^[A-Za-z_$][\w$]*$/.test(name) ? name : JSON.stringify(name);
  // Keys aren't expressions, so they are replaced as text.
  if (entry.is("shorthand_property_identifier")) return lift(entry, [entry.replace(`${keyText}: ${entry.text()}`)]);
  const key = entry.field("key") ?? entry.field("name");
  if (!key) throw new Error(`${at(entry)}: the option has no key to rename`);
  if (key.is("computed_property_name")) throw new Error(`${at(entry)}: the option's key is computed; rename it by hand`);
  return lift(entry, [key.replace(keyText)]);
}

/** Removes an option, with its comma. */
export function removeOption(option: ComponentOption): Edit[] {
  return lift(option.node, [remove(option.node)]);
}

/** Replaces an option's value. */
export function setOptionValue(option: ComponentOption, value: Value): Edit[] {
  if (!option.node.is("pair")) throw new Error(`${at(option.node)}: \`${option.name}\` is a method or shorthand; replace the whole option`);
  return lift(option.node, [replace(option.node.field("value")!, value)]);
}

/** Replaces a whole option entry (`data() {...}` with `data: () => ({...})`). */
export function replaceOption(option: ComponentOption, entry: Value): Edit[] {
  return lift(option.node, [replace(option.node, entry)]);
}

/**
 * Adds an option (`name: value`, or a method's source) to a component:
 * after `after` when the component has that option, else last.
 */
export function addOption(component: Component, entry: Value, options: { after?: string; before?: string } = {}): Edit[] {
  const entries = entriesOf(component.node);
  const anchorAfter = options.after ? entries.find((e) => keyOf(e) === options.after) : null;
  const anchorBefore = options.before ? entries.find((e) => keyOf(e) === options.before) : null;
  if (anchorAfter) return lift(component.node, [insertAfter(anchorAfter, entry)]);
  if (anchorBefore) return lift(component.node, [insertBefore(anchorBefore, entry)]);
  const all = component.node.children().filter((c) => c.isNamed() && !c.is("comment"));
  const last = all[all.length - 1];
  if (last) return lift(component.node, [insertAfter(last, entry)]);
  if (!component.node.is("object")) throw new Error(`${at(component.node)}: the component has no options object to add to`);
  return lift(component.node, [replace(component.node, code(`{ $ENTRY }`, { ENTRY: entry }))]);
}

function keyOf(entry: SgNode): string | null {
  const key = entry.field("key") ?? entry.field("name");
  if (!key) return entry.is("shorthand_property_identifier") ? entry.text() : null;
  return key.text().replace(/^['"]|['"]$/g, "");
}
