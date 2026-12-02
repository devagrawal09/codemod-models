import type { SgNode } from "codemod/ast-grep";
import { apiOf, args, findApiCalls, paramsOf, unquote, usesOf, where } from "./bindings.ts";
import { tableOf } from "./schema.ts";
import { assignment, isFunction, propertyValue, returned, stringValue, unwrap } from "./syntax.ts";

/** One relation declared in a `relations(table, ({ one, many }) => ({ ... }))` call. */
export interface Relation {
  /** The `one(...)` or `many(...)` call. */
  node: SgNode;
  kind: "one" | "many";
  /** Its key, which `with: { <name>: true }` uses. */
  name: string;
  nameNode: SgNode;
  /** The table it belongs to: `relations`' first argument, as written. */
  source: string;
  sourceNode: SgNode;
  /** The table it points to: `one`'s or `many`'s first argument, as written. */
  target: string;
  targetNode: SgNode;
  /** `fields: [posts.authorId]` as column keys; empty when not given. */
  fields: string[];
  fieldsNode: SgNode | null;
  /** `references: [users.id]` as column keys; empty when not given. */
  references: string[];
  referencesNode: SgNode | null;
  /** `relationName`, which pairs the two sides when two tables relate more than once. */
  relationName: string | null;
  relationNameNode: SgNode | null;
  /** The `relations(...)` call it is declared in. */
  relationsNode: SgNode;
  /** The const the `relations(...)` call is assigned to, or null. */
  relationsName: string | null;
}

/** A `relations(table, ...)` call with what it declares. */
export interface RelationsBlock {
  node: SgNode;
  /** The const it is assigned to, or null. */
  name: string | null;
  nameNode: SgNode | null;
  exported: boolean;
  source: string;
  sourceNode: SgNode;
  /** The callback. */
  configNode: SgNode;
  relations: Relation[];
}

function columnKeys(array: SgNode | null): string[] {
  if (!array) return [];
  const items = array.is("array") ? array.children().filter((c) => c.isNamed() && !c.is("comment")) : [array];
  return items.map((item) => (unwrap(item).is("member_expression") ? unwrap(item).field("property")!.text() : item.text()));
}


/** Local names the callback gives `one` and `many`: destructured (`({ one, many: m })`) or a member of one parameter (`(h) => h.one(...)`). */
function helperNames(fn: SgNode): { one: Set<string>; many: Set<string>; object: string | null } {
  const one = new Set<string>();
  const many = new Set<string>();
  const [param] = paramsOf(fn);
  if (!param) return { one, many, object: null };
  if (param.is("identifier")) return { one, many, object: param.text() };
  if (param.is("object_pattern")) {
    for (const child of param.children()) {
      if (child.is("shorthand_property_identifier_pattern")) {
        if (child.text() === "one") one.add("one");
        if (child.text() === "many") many.add("many");
      } else if (child.is("pair_pattern")) {
        const key = child.field("key")?.text();
        const value = child.field("value");
        if (value?.is("identifier") && key === "one") one.add(value.text());
        if (value?.is("identifier") && key === "many") many.add(value.text());
      }
    }
  }
  return { one, many, object: null };
}

function readBlock(call: SgNode): RelationsBlock | null {
  const [sourceNode, configNode] = args(call);
  if (!sourceNode || !isFunction(configNode)) return null;
  const { nameNode, exported } = assignment(call);
  const helpers = helperNames(configNode);
  const object = returned(configNode);
  const relations: Relation[] = [];
  for (const pair of object?.is("object") ? object.children().filter((c) => c.is("pair")) : []) {
    const value = unwrap(pair.field("value")!);
    if (!value.is("call_expression")) continue;
    const fn = value.field("function")!;
    let kind: "one" | "many" | null = null;
    if (fn.is("identifier") && helpers.one.has(fn.text())) kind = "one";
    else if (fn.is("identifier") && helpers.many.has(fn.text())) kind = "many";
    else if (fn.is("member_expression") && helpers.object && fn.field("object")?.text() === helpers.object) {
      const p = fn.field("property")?.text();
      if (p === "one" || p === "many") kind = p;
    }
    if (!kind) continue;
    const [targetNode, config] = args(value);
    if (!targetNode) continue;
    const fieldsNode = propertyValue(config, "fields");
    const referencesNode = propertyValue(config, "references");
    const relationNameNode = propertyValue(config, "relationName");
    const nameKey = pair.field("key")!;
    relations.push({
      node: value,
      kind,
      name: unquote(nameKey.text()),
      nameNode: nameKey,
      source: sourceNode.text(),
      sourceNode,
      target: targetNode.text(),
      targetNode,
      fields: columnKeys(fieldsNode),
      fieldsNode,
      references: columnKeys(referencesNode),
      referencesNode,
      relationName: stringValue(relationNameNode),
      relationNameNode,
      relationsNode: call,
      relationsName: nameNode?.text() ?? null,
    });
  }
  return { node: call, name: nameNode?.text() ?? null, nameNode: nameNode ?? null, exported, source: sourceNode.text(), sourceNode, configNode, relations };
}

/** Every `relations(table, ...)` call in `node`'s subtree, with its relations. */
export function findRelationBlocks(node: SgNode): RelationsBlock[] {
  return findApiCalls(node, ["relations"])
    .filter((c) => c.api.module === "drizzle-orm")
    .map((c) => readBlock(c.node))
    .filter((b): b is RelationsBlock => b !== null);
}

/** Every relation declared in `node`'s subtree, one record per `one(...)` or `many(...)`. */
export function findRelations(node: SgNode): Relation[] {
  return findRelationBlocks(node).flatMap((b) => b.relations);
}

/** Whether `node` is a `relations(...)` call from drizzle-orm. */
export function isRelationsCall(node: SgNode): boolean {
  return node.is("call_expression") && apiOf(node.field("function"))?.name === "relations";
}

/**
 * The relation on the other table that pairs with `relation`, as Drizzle pairs
 * them: the one with the same `relationName`, or, without one, the only
 * relation back to `relation`'s table. Null when there is none. Relations
 * blocks anywhere in the workspace count, when their table is written as the
 * table's own name or an import of it. Throws when more than one could pair.
 */
export function oppositeOf(relation: Relation): Relation | null {
  const source = tableOf(relation.sourceNode);
  const target = tableOf(relation.targetNode);
  if (!source?.nameNode || !target?.nameNode) return null;
  const blocks = new Map<string, RelationsBlock>();
  for (const name of [target.nameNode, ...usesOf(target.nameNode)]) {
    const call = name.parent()?.parent();
    if (!call?.is("call_expression") || args(call)[0]?.key() !== name.key() || !isRelationsCall(call)) continue;
    const block = readBlock(call);
    if (block) blocks.set(call.key(), block);
  }
  const candidates = [...blocks.values()].flatMap((b) => b.relations).filter((r) =>
    r.node.key() !== relation.node.key() &&
    r.relationName === relation.relationName &&
    tableOf(r.targetNode)?.node.key() === source.node.key());
  if (candidates.length > 1) {
    throw new Error(`${where(relation.node)}: ${candidates.length} relations on ${target.name} point back to ${source.name} (${candidates.map((c) => c.name).join(", ")}); give both sides the same relationName`);
  }
  return candidates[0] ?? null;
}
