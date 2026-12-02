import type { Edit, SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";
import { drizzle as drizzle0, type QueryConfig } from "@codemod-models/drizzle-0";
import { args, members, paramsOf, paramsText, returned, unquote, unwrap, where } from "./util.ts";

/** What a filter or order item is read against: the callback's table and operator names, or the query's table. */
export interface QueryScope {
  /** The schema key of the table queried (`users`), or null when unknown (a `with` entry the relations don't name). */
  table: string | null;
  /** A callback's first parameter (`u` in `(u, { eq }) => ...`), or null for the SQL form. */
  tableParam: string | null;
  /** Operators destructured from a callback's second parameter: local name → operator. */
  operators: Map<string, string>;
  /** A callback's second parameter when it isn't destructured (`ops` in `ops.eq(...)`). */
  operatorsParam: string | null;
}

const COLUMN_OPS: Record<string, string> = {
  ne: "ne", gt: "gt", gte: "gte", lt: "lt", lte: "lte",
  like: "like", ilike: "ilike", notLike: "notLike", notIlike: "notIlike",
  inArray: "in", notInArray: "notIn",
  arrayContains: "arrayContains", arrayContained: "arrayContained", arrayOverlaps: "arrayOverlaps",
};

/** The scope of a 0.x callback `(table, operators) => ...`. */
export function callbackScope(fn: SgNode, table: string | null): QueryScope {
  const [first, second] = paramsOf(fn);
  const operators = new Map<string, string>();
  if (second?.is("object_pattern")) {
    for (const child of second.children()) {
      if (child.is("shorthand_property_identifier_pattern")) operators.set(child.text(), child.text());
      else if (child.is("pair_pattern") && child.field("value")?.is("identifier")) operators.set(child.field("value")!.text(), unquote(child.field("key")!.text()));
    }
  }
  return { table, tableParam: first?.is("identifier") ? first.text() : null, operators, operatorsParam: second?.is("identifier") ? second.text() : null };
}

/** The column key `node` reads from the scope's table (`u.name`, `users.name`), or null. */
function columnKey(node: SgNode, scope: QueryScope): string | null {
  const n = unwrap(node);
  if (!n.is("member_expression")) return null;
  const object = n.field("object")!;
  const key = n.field("property")!.text();
  if (scope.tableParam && object.text() === scope.tableParam) return key;
  if (scope.table && drizzle0().tableOf(object)?.name === scope.table) return key;
  return null;
}

/** The Drizzle operator a callee names: a destructured or member operator of the callback, or an import from drizzle-orm. */
function operatorOf(callee: SgNode, scope: QueryScope): string | null {
  if (callee.is("identifier") && scope.operators.has(callee.text())) return scope.operators.get(callee.text())!;
  if (callee.is("member_expression") && scope.operatorsParam && callee.field("object")?.text() === scope.operatorsParam) return callee.field("property")!.text();
  const api = drizzle0().apiOf(callee);
  return api?.module === "drizzle-orm" ? api.name : null;
}

/** A literal Drizzle compares by value: a string, number, boolean or template without substitutions. */
function isLiteral(node: SgNode): boolean {
  const n = unwrap(node);
  return n.is("string") || n.is("number") || n.is("true") || n.is("false") || (n.is("template_string") && !n.find({ rule: { kind: "template_substitution" } }));
}

interface Entry { key: string; text: string }

function entries(condition: SgNode, scope: QueryScope): Entry[] | null {
  const call = unwrap(condition);
  if (!call.is("call_expression")) return null;
  const op = operatorOf(call.field("function")!, scope);
  if (!op) return null;
  const list = args(call);
  if (list.some((a) => a.is("spread_element"))) return null;
  if (op === "and" || op === "or") {
    const parts = list.map((a) => entries(a, scope));
    if (!parts.length || parts.some((p) => p === null)) return null;
    const groups = parts as Entry[][];
    if (op === "or") return [{ key: "OR", text: `OR: [${groups.map(render).join(", ")}]` }];
    const flat = groups.flat();
    const keys = flat.map((e) => e.key);
    return new Set(keys).size === keys.length ? flat : [{ key: "AND", text: `AND: [${groups.map(render).join(", ")}]` }];
  }
  if (op === "not") {
    const inner = list.length === 1 ? entries(list[0]!, scope) : null;
    return inner ? [{ key: "NOT", text: `NOT: ${render(inner)}` }] : null;
  }
  const [column, value] = list;
  const key = column ? columnKey(column, scope) : null;
  if (!key) return null;
  if (op === "isNull" || op === "isNotNull") return list.length === 1 ? [{ key, text: `${key}: { ${op}: true }` }] : null;
  if (!value || list.length !== 2 || columnKey(value, scope)) return null;
  // A non-literal stays under `eq`: an object value (a Date) would read as a filter.
  if (op === "eq") return [{ key, text: `${key}: ${isLiteral(value) ? value.text() : `{ eq: ${value.text()} }`}` }];
  if (op in COLUMN_OPS) return [{ key, text: `${key}: { ${COLUMN_OPS[op]}: ${value.text()} }` }];
  return null;
}

function render(list: Entry[]): string {
  return `{ ${list.map((e) => e.text).join(", ")} }`;
}

/**
 * A 0.x condition as a 1.x object filter: `and(eq(u.id, 1), isNull(u.deletedAt))`
 * becomes `{ id: 1, deletedAt: { isNull: true } }`; `or`, `not` and a column
 * filtered twice become `OR`, `NOT` and `AND`. Null when any part isn't a
 * column of the scope's table compared with an operator that has an object
 * form (`sql`, `exists`, `between`, a column on each side).
 */
export function toObjectFilter(condition: SgNode, scope: QueryScope): string | null {
  const list = entries(condition, scope);
  return list ? render(list) : null;
}

/**
 * A 0.x `where` as a 1.x one: an object filter when `toObjectFilter` can
 * write one, else `{ RAW: ... }` around the callback (1.x passes it the
 * same operators) or the SQL.
 */
export function whereToV1(where: NonNullable<QueryConfig["where"]>, table: string | null): string {
  const node = unwrap(where.node);
  if (where.form === "callback") {
    // A block body with more than its `return` keeps the callback whole.
    const block = node.field("body");
    const single = !block?.is("statement_block") || members(block).length === 1;
    const body = single ? returned(node) : null;
    const filter = body ? toObjectFilter(body, callbackScope(node, table)) : null;
    return filter ?? `{ RAW: ${where.node.text()} }`;
  }
  return toObjectFilter(node, { table, tableParam: null, operators: new Map(), operatorsParam: null }) ?? `{ RAW: ${where.node.text()} }`;
}

/** One order item as `[column, direction]`: `u.name`, `asc(u.name)`, `desc(u.name)`. */
function orderItem(item: SgNode, scope: QueryScope): [string, "asc" | "desc"] | null {
  const n = unwrap(item);
  if (n.is("call_expression")) {
    const op = operatorOf(n.field("function")!, scope);
    const [column] = args(n);
    const key = column && args(n).length === 1 ? columnKey(column, scope) : null;
    return (op === "asc" || op === "desc") && key ? [key, op] : null;
  }
  const key = columnKey(n, scope);
  return key ? [key, "asc"] : null;
}

/**
 * A 0.x `orderBy` as a 1.x one. An array or a single column (`[desc(users.id)]`)
 * becomes an object (`{ id: "desc" }`) when every item is a column of the
 * query's table, else a callback returning it. A callback stays: 1.x passes
 * it the same `asc`, `desc` and `sql`.
 */
export function orderByToV1(orderBy: NonNullable<QueryConfig["orderBy"]>, table: string | null): string | null {
  if (orderBy.form === "callback") return null;
  const node = unwrap(orderBy.node);
  const items = node.is("array") ? members(node) : [node];
  const scope: QueryScope = { table, tableParam: null, operators: new Map(), operatorsParam: null };
  const pairs = items.map((i) => orderItem(i, scope));
  const keys = pairs.map((p) => p?.[0]);
  if (pairs.every((p) => p !== null) && new Set(keys).size === keys.length) {
    return `{ ${(pairs as [string, string][]).map(([k, d]) => `${k}: "${d}"`).join(", ")} }`;
  }
  return `() => ${orderBy.node.text()}`;
}

/** `sql\`...\`.as("name")` without its `.as(...)`. */
function withoutAlias(node: SgNode): string {
  const n = unwrap(node);
  const fn = n.is("call_expression") ? n.field("function") : null;
  return fn?.is("member_expression") && fn.field("property")?.text() === "as" ? fn.field("object")!.text() : node.text();
}

/**
 * A 0.x `extras` as a 1.x one: 1.x names each extra by its key, so
 * `.as("name")` goes, and a callback returning an object becomes one
 * callback per key, with the same parameters.
 */
export function extrasToV1(extras: NonNullable<QueryConfig["extras"]>): string {
  const node = unwrap(extras.node);
  if (extras.form === "object") {
    return `{ ${members(node).map((m) => (m.is("pair") ? `${m.field("key")!.text()}: ${withoutAlias(m.field("value")!)}` : m.text())).join(", ")} }`;
  }
  const body = returned(node);
  if (!body?.is("object")) throw new Error(`${where(extras.node)}: the extras callback doesn't return an object literal, so its extras can't be split by name`);
  const params = paramsText(node);
  return `{ ${members(body).map((m) => {
    if (!m.is("pair")) throw new Error(`${where(m)}: only \`name: sql\\\`...\\\`\` extras can move to 1.x, not \`${m.text()}\``);
    return `${m.field("key")!.text()}: (${params}) => ${withoutAlias(m.field("value")!)}`;
  }).join(", ")} }`;
}

function configEdits(config: QueryConfig, table: string | null, targets: Readonly<Record<string, Readonly<Record<string, string>>>>): Edit[] {
  const edits: Edit[] = [];
  if (config.where) edits.push(replace(config.where.node, whereToV1(config.where, table)));
  if (config.orderBy) {
    const order = orderByToV1(config.orderBy, table);
    if (order) edits.push(replace(config.orderBy.node, order));
  }
  if (config.extras) edits.push(replace(config.extras.node, extrasToV1(config.extras)));
  for (const entry of config.with) {
    if (entry.config) edits.push(...configEdits(entry.config, (table && targets[table]?.[entry.name]) ?? null, targets));
  }
  return edits;
}

/**
 * Rewrite a file's relational queries (`db.query.users.findMany({ ... })`)
 * for 1.x: `where` to an object filter (or `RAW`), `orderBy` to an object,
 * `extras` keyed by name, in nested `with` configs too. `targets` (from
 * `readRelationTargets` of every file) say which table each `with` entry
 * reads, for filters written against the table itself.
 */
export function migrateQueries(root: SgNode, targets: Readonly<Record<string, Readonly<Record<string, string>>>> = {}): Edit[] {
  return drizzle0().findQueries(root).flatMap((query) => (query.config ? configEdits(query.config, query.table, targets) : []));
}

