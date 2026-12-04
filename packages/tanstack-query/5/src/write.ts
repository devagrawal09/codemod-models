import { code, ensureImport, insertBefore, replace } from "codemod/ast-edit";
import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import type { CommitChange } from "codemod/workflow";
import {
  describeKey, keyMatches, languageOf, removeProperty, renameProperty, setProperty, where, type KeyValue, type QueryKey,
} from "./lib.ts";
import type { Mutation, Query } from "./read.ts";

type Edit = { startPos: number; endPos: number; insertedText: string };

function optionsOrThrow(target: Query | Mutation, helper: string): SgNode {
  if (target.optionsNode) return target.optionsNode;
  const hint = target.sourceNode ? `; its options come from ${where(target.sourceNode)}, edit that one` : "";
  throw new Error(`${helper}: the ${target.api}() at ${where(target.node)} has no inline options object${hint}`);
}

/** Sets an option of a query or mutation to `value` (code). */
export function setOption(target: Query | Mutation, name: string, value: string): CommitChange[] {
  return setProperty(optionsOrThrow(target, `setOption('${name}')`), name, value);
}

export function removeOption(target: Query | Mutation, name: string): CommitChange[] {
  return removeProperty(optionsOrThrow(target, `removeOption('${name}')`), name);
}

export function renameOption(target: Query | Mutation, from: string, to: string): CommitChange[] {
  return renameProperty(optionsOrThrow(target, `renameOption('${from}')`), from, to);
}

function literal(value: KeyValue, like: SgNode | null): string {
  if (typeof value !== "string") return JSON.stringify(value);
  const q = like && (like.kind() === "string" || like.kind() === "template_string") ? like.text()[0]! : "'";
  return `${q}${value.replaceAll("\\", "\\\\").replaceAll(q, `\\${q}`)}${q}`;
}

export interface RenameKeyOptions {
  /** What to do with a key that may or may not start with `from` (a dynamic part decides): `throw` (default) names them; `skip` leaves them. */
  unsure?: "throw" | "skip";
}

/**
 * The edits that make every key in `keys` that starts with `from` start
 * with `to`. Parts written in a key factory or a `const` are edited there,
 * once.
 */
export function renameKeys(keys: QueryKey[], from: readonly KeyValue[], to: readonly KeyValue[], options: RenameKeyOptions = {}): CommitChange[] {
  if (from.length === 0) throw new Error("renameQueryKey(): `from` is empty; give the key prefix to rename");
  const unsure: QueryKey[] = [];
  const changes: CommitChange[] = [];
  const done = new Set<string>();
  const once = (node: SgNode, change: () => CommitChange) => {
    const id = `${node.getRoot().filename()}:${node.range().start.index}:${node.range().end.index}`;
    if (done.has(id)) return;
    done.add(id);
    changes.push(change());
  };
  for (const key of keys) {
    const match = keyMatches(key, from);
    if (match === "unsure") unsure.push(key);
    if (match !== "match") continue;
    const parts = key.parts.slice(0, from.length);
    if (from.length === to.length) {
      parts.forEach((part, i) => {
        if (part.value !== to[i]) once(part.node, () => replace(part.node, literal(to[i]!, part.node)));
      });
      continue;
    }
    // A prefix of another length is rewritten as one span, so its parts must sit side by side in one array.
    const parent = parts[0]!.node.parent();
    const together = parts.every((p, i) => p.node.parent()?.equals(parent!) && (i === 0 || p.node.prev()?.prev()?.equals(parts[i - 1]!.node)));
    if (!parent || !together) {
      throw new Error(
        `renameQueryKey(): the key at ${where(key.node)} builds its first ${from.length} parts in more than one place (${describeKey(key)}); a prefix of another length can only be renamed where the parts are written together. Rename it to a prefix of the same length, or edit it by hand.`,
      );
    }
    const first = parts[0]!.node;
    const last = parts.at(-1)!.node;
    once(first, () => {
      const edit = first.replace(first.text()) as unknown as Edit;
      edit.startPos = first.range().start.index;
      edit.endPos = last.range().end.index;
      edit.insertedText = to.map((v) => literal(v, first)).join(", ");
      return edit as unknown as CommitChange;
    });
  }
  if (unsure.length && options.unsure !== "skip") {
    throw new Error(
      `renameQueryKey(): ${unsure.length} key(s) may or may not start with ${JSON.stringify(from)}: ${unsure.map((k) => `${where(k.node)} ${describeKey(k)}`).join("; ")}. Pass { unsure: "skip" } to leave them, or make those parts literal.`,
    );
  }
  return changes;
}

export interface ToQueryOptionsOptions {
  /** Export the new declaration; default false. */
  exported?: boolean;
}

/** Names inside `node` defined in `scope` but outside `node`: what an extracted expression would need as parameters. */
function localsUsed(node: SgNode, scope: SgNode): string[] {
  const lang = languageOf(node.getRoot().filename());
  const names: string[] = [];
  const { start, end } = scope.range();
  for (const id of node.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier" }] } })) {
    const parent = id.parent();
    if (parent?.kind() === "member_expression" && parent.field("property")?.equals(id)) continue;
    if (parent?.kind() === "pair" && parent.field("key")?.equals(id)) continue;
    let def: SgNode | undefined;
    try {
      def = symbols(lang).definition.get(id)?.[0]?.node;
    } catch {
      continue;
    }
    if (!def || def.getRoot().filename() !== node.getRoot().filename()) continue;
    const at = def.range().start.index;
    const inside = at >= node.range().start.index && at < node.range().end.index;
    if (!inside && at >= start.index && at < end.index && !names.includes(id.text())) names.push(id.text());
  }
  return names;
}

function topLevelStatement(node: SgNode): SgNode {
  let current = node;
  for (const ancestor of node.ancestors()) {
    if (ancestor.kind() === "program") return current;
    current = ancestor;
  }
  return current;
}

/**
 * Moves a query's inline options into `const <name> = queryOptions({...})`
 * above the statement that holds the query, and passes that instead
 * (`useQuery(todoOptions)`, or `() => todoOptions` for a getter). Names the
 * options use from the enclosing function become parameters:
 * `const todoOptions = (id) => queryOptions({...})` and `useQuery(todoOptions(id))`.
 */
export function toQueryOptions(query: Query, name: string, packageName: string, options: ToQueryOptionsOptions = {}): CommitChange[] {
  const object = optionsOrThrow(query, `toQueryOptions('${name}')`);
  if (query.kind === "options" || query.kind === "infinite-options") return [];
  const infinite = query.kind === "infinite" || query.kind === "suspense-infinite" || query.kind === "prefetch-infinite";
  if (query.kind === "queries-entry" || query.kind === "client") {
    throw new Error(`toQueryOptions('${name}'): ${where(query.node)} is a ${query.kind === "client" ? `${query.api}() call` : "useQueries() entry"}; only hooks are moved`);
  }
  const statement = topLevelStatement(query.node);
  const file = statement.getRoot().root();
  if (file.findAll({ rule: { kind: "variable_declarator" } }).some((d) => d.field("name")?.text() === name)) {
    throw new Error(`toQueryOptions('${name}'): ${file.getRoot().relativeFilename()} already declares ${name}`);
  }
  const params = statement.equals(query.node) ? [] : localsUsed(object, statement);
  const factory = infinite ? "infiniteQueryOptions" : "queryOptions";
  const { name: local, edit } = ensureImport(file, { from: packageName, name: factory });
  const value = params.length ? `(${params.join(", ")}) => ${local}(${object.text()})` : `${local}(${object.text()})`;
  const declaration = `${options.exported ? "export " : ""}const ${name} = ${value}`;
  const reference = params.length ? `${name}(${params.join(", ")})` : name;
  const changes: CommitChange[] = [];
  if (edit) changes.push(edit);
  const insert = insertBefore(statement, code(declaration)) as unknown as Edit;
  // code() writes a `;`; keep the file's style when the statement it goes before has none.
  if (!statement.text().trimEnd().endsWith(";")) insert.insertedText = insert.insertedText.replace(/;(\s*)$/, "$1");
  if (!insert.insertedText.endsWith("\n\n")) insert.insertedText = `${insert.insertedText}\n`;
  changes.push(insert as unknown as CommitChange);
  // `() => ({ ... })` becomes `() => todoOptions`, without the parentheses.
  const wrapper = object.parent();
  const target = wrapper?.kind() === "parenthesized_expression" && query.getterNode?.field("body")?.equals(wrapper) ? wrapper : object;
  changes.push(replace(target, code(reference)));
  return changes;
}
