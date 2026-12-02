import type { SgNode } from "codemod/ast-grep";
import { args, findApiCalls, paramsOf, unquote, where } from "./bindings.ts";
import { assignment, isFunction, propertyValue, returned, stringValue, unwrap } from "./syntax.ts";

/** A column in a relation's `from` or `to`: `r.posts.authorId`, maybe `.through(r.usersToGroups.userId)`. */
export interface ColumnRef {
  node: SgNode;
  /** The table's key in the schema (`posts`). */
  table: string;
  /** The column's key (`authorId`). */
  column: string;
  /** The junction column of a many-to-many relation, from `.through(...)`. */
  through: { node: SgNode; table: string; column: string } | null;
}

/** One relation: `author: r.one.users({ from: r.posts.authorId, to: r.users.id })`. */
export interface Relation {
  /** The `r.one.users(...)` or `r.many.posts(...)` call. */
  node: SgNode;
  kind: "one" | "many";
  /** Its key, which `with: { <name>: true }` uses. */
  name: string;
  nameNode: SgNode;
  /** The schema key of the table it belongs to. */
  source: string;
  /** The schema key of the table it points to (`users` in `r.one.users`). */
  target: string;
  targetNode: SgNode;
  /** The config object, or null for `r.many.posts()`. */
  configNode: SgNode | null;
  /** `from` columns; empty when not given (Drizzle then takes them from the relation back). */
  from: ColumnRef[];
  fromNode: SgNode | null;
  /** `to` columns; empty when not given. */
  to: ColumnRef[];
  toNode: SgNode | null;
  /** `alias`, which pairs the two sides when two tables relate more than once. */
  alias: string | null;
  aliasNode: SgNode | null;
  /** `optional` of a `one`: false when written `optional: false`; null when not written (Drizzle's default is true). */
  optional: boolean | null;
  optionalNode: SgNode | null;
  /** `where`, a filter on the target. */
  whereNode: SgNode | null;
  /** The `defineRelations(...)` call it is declared in. */
  definitionNode: SgNode;
}

/** The relations of one table in a definition: `users: { posts: r.many.posts() }`. */
export interface RelationsTable {
  /** The pair. */
  node: SgNode;
  key: string;
  keyNode: SgNode;
  /** The object of relations. */
  objectNode: SgNode;
  relations: Relation[];
}

/** A `defineRelations(schema, (r) => ({ ... }))` or `defineRelationsPart(...)` call. */
export interface RelationsDefinition {
  node: SgNode;
  api: "defineRelations" | "defineRelationsPart";
  /** The const it is assigned to, or null. */
  name: string | null;
  nameNode: SgNode | null;
  exported: boolean;
  /** The schema argument: a namespace import, an object of tables. */
  schemaNode: SgNode;
  /** The callback, or null for `defineRelations(schema)`. */
  configNode: SgNode | null;
  tables: RelationsTable[];
}

interface Helpers {
  /** The callback's parameter name (`r`), when it isn't destructured. */
  object: string | null;
  one: Set<string>;
  many: Set<string>;
  /** Destructured table names: local name → schema key. */
  tables: Map<string, string>;
}

function helpersOf(fn: SgNode): Helpers {
  const helpers: Helpers = { object: null, one: new Set(), many: new Set(), tables: new Map() };
  const [param] = paramsOf(fn);
  if (param?.is("identifier")) helpers.object = param.text();
  if (param?.is("object_pattern")) {
    for (const child of param.children()) {
      const [key, local] = child.is("shorthand_property_identifier_pattern")
        ? [child.text(), child.text()]
        : child.is("pair_pattern") && child.field("value")?.is("identifier")
          ? [unquote(child.field("key")!.text()), child.field("value")!.text()]
          : [null, null];
      if (!key || !local) continue;
      if (key === "one") helpers.one.add(local);
      else if (key === "many") helpers.many.add(local);
      else helpers.tables.set(local, key);
    }
  }
  return helpers;
}

/** The schema key `node` (`r.users` or a destructured `users`) names, or null. */
function tableKey(node: SgNode, helpers: Helpers): string | null {
  const n = unwrap(node);
  if (n.is("identifier")) return helpers.tables.get(n.text()) ?? null;
  if (n.is("member_expression") && helpers.object && n.field("object")?.text() === helpers.object) return n.field("property")!.text();
  return null;
}

function columnRef(node: SgNode, helpers: Helpers): ColumnRef | null {
  let n = unwrap(node);
  let through: ColumnRef["through"] = null;
  const fn = n.is("call_expression") ? n.field("function") : null;
  if (fn?.is("member_expression") && fn.field("property")?.text() === "through") {
    const inner = args(n)[0];
    const junction = inner ? columnRef(inner, helpers) : null;
    if (junction) through = { node: junction.node, table: junction.table, column: junction.column };
    n = unwrap(fn.field("object")!);
  }
  if (!n.is("member_expression")) return null;
  const table = tableKey(n.field("object")!, helpers);
  return table ? { node, table, column: n.field("property")!.text(), through } : null;
}

function columnRefs(node: SgNode | null, helpers: Helpers): ColumnRef[] {
  if (!node) return [];
  const n = unwrap(node);
  const items = n.is("array") ? n.children().filter((c) => c.isNamed() && !c.is("comment")) : [n];
  return items.map((i) => columnRef(i, helpers)).filter((c): c is ColumnRef => c !== null);
}

/** `r.one.users` (or a destructured `one.users`): its kind and target, or null. */
function relationCallee(fn: SgNode, helpers: Helpers): { kind: "one" | "many"; targetNode: SgNode } | null {
  if (!fn.is("member_expression")) return null;
  const targetNode = fn.field("property")!;
  const base = fn.field("object")!;
  if (base.is("identifier")) {
    if (helpers.one.has(base.text())) return { kind: "one", targetNode };
    if (helpers.many.has(base.text())) return { kind: "many", targetNode };
    return null;
  }
  if (base.is("member_expression") && helpers.object && base.field("object")?.text() === helpers.object) {
    const p = base.field("property")!.text();
    if (p === "one" || p === "many") return { kind: p, targetNode };
  }
  return null;
}

function readDefinition(call: SgNode, api: RelationsDefinition["api"]): RelationsDefinition | null {
  const [schemaNode, configNode] = args(call);
  if (!schemaNode) return null;
  const { nameNode, exported } = assignment(call);
  const tables: RelationsTable[] = [];
  if (isFunction(configNode)) {
    const helpers = helpersOf(configNode);
    const object = returned(configNode);
    for (const tablePair of object?.is("object") ? object.children().filter((c) => c.is("pair")) : []) {
      const keyNode = tablePair.field("key")!;
      const key = unquote(keyNode.text());
      const objectNode = unwrap(tablePair.field("value")!);
      const relations: Relation[] = [];
      for (const pair of objectNode.is("object") ? objectNode.children().filter((c) => c.is("pair")) : []) {
        const value = unwrap(pair.field("value")!);
        if (!value.is("call_expression")) continue;
        const callee = relationCallee(value.field("function")!, helpers);
        if (!callee) continue;
        const config = args(value)[0] ? unwrap(args(value)[0]!) : null;
        const configObject = config?.is("object") ? config : null;
        const fromNode = propertyValue(configObject, "from");
        const toNode = propertyValue(configObject, "to");
        const aliasNode = propertyValue(configObject, "alias");
        const optionalNode = propertyValue(configObject, "optional");
        const name = pair.field("key")!;
        relations.push({
          node: value,
          kind: callee.kind,
          name: unquote(name.text()),
          nameNode: name,
          source: key,
          target: callee.targetNode.text(),
          targetNode: callee.targetNode,
          configNode: configObject,
          from: columnRefs(fromNode, helpers),
          fromNode,
          to: columnRefs(toNode, helpers),
          toNode,
          alias: stringValue(aliasNode),
          aliasNode,
          optional: optionalNode?.text() === "false" ? false : optionalNode?.text() === "true" ? true : null,
          optionalNode,
          whereNode: propertyValue(configObject, "where"),
          definitionNode: call,
        });
      }
      tables.push({ node: tablePair, key, keyNode, objectNode, relations });
    }
  }
  return { node: call, api, name: nameNode?.text() ?? null, nameNode, exported, schemaNode, configNode: isFunction(configNode) ? configNode : null, tables };
}

/** Every `defineRelations(...)` and `defineRelationsPart(...)` call in `node`'s subtree, with its tables and relations. */
export function findRelationDefinitions(node: SgNode): RelationsDefinition[] {
  return findApiCalls(node, ["defineRelations", "defineRelationsPart"])
    .filter((c) => c.api.module === "drizzle-orm")
    .map((c) => readDefinition(c.node, c.api.name as RelationsDefinition["api"]))
    .filter((d): d is RelationsDefinition => d !== null);
}

/** Every relation declared in `node`'s subtree. */
export function findRelations(node: SgNode): Relation[] {
  return findRelationDefinitions(node).flatMap((d) => d.tables.flatMap((t) => t.relations));
}

/**
 * The relation back that gives `relation` its columns when it has no
 * `from`/`to`, found as Drizzle finds it: in the same definition, on the
 * target table, with the same `alias`, or, without one, the only relation
 * back with no alias. Null when there is none. Throws when more than one
 * could pair.
 */
export function oppositeOf(relation: Relation): Relation | null {
  const definition = readDefinition(relation.definitionNode, "defineRelations")!;
  const targetTable = definition.tables.find((t) => t.key === relation.target);
  const candidates = (targetTable?.relations ?? []).filter((r) =>
    r.node.key() !== relation.node.key() && (relation.alias ? r.alias === relation.alias : r.target === relation.source && r.alias === null));
  if (candidates.length > 1) {
    throw new Error(`${where(relation.node)}: ${candidates.length} relations on ${relation.target} could pair with ${relation.source}.${relation.name} (${candidates.map((c) => c.name).join(", ")}); give both sides the same alias`);
  }
  return candidates[0] ?? null;
}
