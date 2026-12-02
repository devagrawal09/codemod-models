import type { SgNode } from "codemod/ast-grep";
import { args, unquote } from "./bindings.ts";
import { tableOf } from "./schema.ts";
import { isFunction, propertyNode, unwrap } from "./syntax.ts";

/** A relational query's config object (`findMany({ ... })`, or a `with` entry's). */
export interface QueryConfig {
  node: SgNode;
  /** `where`: a callback `(users, { eq }) => eq(users.id, 1)`, or an SQL expression `eq(users.id, 1)`. */
  where: { node: SgNode; form: "callback" | "sql" } | null;
  /** `orderBy`: a callback, an array of columns and `asc()`/`desc()`, or one of those alone. */
  orderBy: { node: SgNode; form: "callback" | "array" | "single" } | null;
  columnsNode: SgNode | null;
  /** `extras`: a callback returning aliased SQL, or an object of `sql\`...\`.as("name")`. */
  extras: { node: SgNode; form: "callback" | "object" } | null;
  limitNode: SgNode | null;
  offsetNode: SgNode | null;
  /** `with: { posts: true, author: { columns: ... } }`, one entry per relation. */
  with: WithEntry[];
}

export interface WithEntry {
  /** The pair. */
  node: SgNode;
  /** The relation's name. */
  name: string;
  nameNode: SgNode;
  valueNode: SgNode;
  /** The nested config, or null for `true`. */
  config: QueryConfig | null;
}

/** A relational query: `db.query.users.findMany({ ... })`. */
export interface Query {
  node: SgNode;
  method: "findMany" | "findFirst";
  /** The schema key it queries (`users`). */
  table: string;
  tableNode: SgNode;
  /** The database or transaction it runs on (`db`, `tx`). */
  dbNode: SgNode;
  /** The config, or null when called with none. */
  config: QueryConfig | null;
}

function value(object: SgNode, key: string): SgNode | null {
  const p = propertyNode(object, key);
  return p?.is("pair") ? p.field("value") : p;
}

/** Read a relational query config object. */
export function readQueryConfig(object: SgNode): QueryConfig {
  const where = value(object, "where");
  const orderBy = value(object, "orderBy");
  const extras = value(object, "extras");
  const withNode = value(object, "with");
  const entries: WithEntry[] = [];
  if (withNode?.is("object")) {
    for (const pair of withNode.children().filter((c) => c.is("pair"))) {
      const valueNode = pair.field("value")!;
      const inner = unwrap(valueNode);
      entries.push({
        node: pair,
        name: unquote(pair.field("key")!.text()),
        nameNode: pair.field("key")!,
        valueNode,
        config: inner.is("object") ? readQueryConfig(inner) : null,
      });
    }
  }
  return {
    node: object,
    where: where ? { node: where, form: isFunction(where) ? "callback" : "sql" } : null,
    orderBy: orderBy ? { node: orderBy, form: isFunction(orderBy) ? "callback" : unwrap(orderBy).is("array") ? "array" : "single" } : null,
    columnsNode: value(object, "columns"),
    extras: extras ? { node: extras, form: isFunction(extras) ? "callback" : "object" } : null,
    limitNode: value(object, "limit"),
    offsetNode: value(object, "offset"),
    with: entries,
  };
}

/**
 * Every relational query (`<db>.query.<table>.findMany|findFirst(...)`) in
 * `node`'s subtree. Matched by shape: the receiver isn't checked to be a
 * Drizzle client (see GAPS.md).
 */
export function findQueries(node: SgNode): Query[] {
  const out: Query[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (!fn?.is("member_expression")) continue;
    const method = fn.field("property")?.text();
    if (method !== "findMany" && method !== "findFirst") continue;
    const tableAccess = fn.field("object");
    if (!tableAccess?.is("member_expression")) continue;
    const queryAccess = tableAccess.field("object");
    if (!queryAccess?.is("member_expression") || queryAccess.field("property")?.text() !== "query") continue;
    const tableNode = tableAccess.field("property")!;
    const config = args(call)[0] ? unwrap(args(call)[0]!) : null;
    out.push({
      node: call,
      method,
      table: tableNode.text(),
      tableNode,
      dbNode: queryAccess.field("object")!,
      config: config?.is("object") ? readQueryConfig(config) : null,
    });
  }
  return out;
}

const BUILDER_OPS: Record<string, BuilderQuery["op"]> = {
  select: "select",
  selectDistinct: "select",
  selectDistinctOn: "select",
  insert: "insert",
  update: "update",
  delete: "delete",
  $count: "count",
};

/** A query built with the SQL-like builder: `db.select().from(users).where(...)`, `db.insert(users).values(...)`. */
export interface BuilderQuery {
  /** The whole chain, outermost call. */
  node: SgNode;
  op: "select" | "insert" | "update" | "delete" | "count";
  /** The first call: `db.select(...)`, `db.insert(users)`. */
  baseNode: SgNode;
  dbNode: SgNode;
  /** The table it reads or writes (`from(...)`'s, or `insert`/`update`/`delete`/`$count`'s argument). */
  tableNode: SgNode;
  /** The table's const name. */
  table: string;
  /** The chained calls after the first, in order: `["from", "where", "orderBy"]`. */
  methods: string[];
  whereNode: SgNode | null;
  joins: { kind: string; tableNode: SgNode; onNode: SgNode | null }[];
}

/**
 * Every builder query in `node`'s subtree whose table resolves to a Drizzle
 * table in the workspace (a query on a subquery or a table from outside the
 * workspace is left out).
 */
export function findBuilderQueries(node: SgNode): BuilderQuery[] {
  const out: BuilderQuery[] = [];
  for (const base of node.findAll({ rule: { kind: "call_expression" } })) {
    const fn = base.field("function");
    if (!fn?.is("member_expression")) continue;
    const name = fn.field("property")?.text() ?? "";
    const op = BUILDER_OPS[name];
    if (!op) continue;
    const chain: { name: string; call: SgNode }[] = [];
    let n = base;
    for (;;) {
      const member = n.parent();
      const call = member?.parent();
      if (!member?.is("member_expression") || member.field("object")?.key() !== n.key() || !call?.is("call_expression")) break;
      chain.push({ name: member.field("property")!.text(), call });
      n = call;
    }
    const tableNode = op === "select" ? args(chain.find((c) => c.name === "from")?.call ?? base)[0] : args(base)[0];
    if (!tableNode || (op === "select" && !chain.some((c) => c.name === "from"))) continue;
    const table = tableOf(tableNode);
    if (!table) continue;
    const where = chain.find((c) => c.name === "where");
    out.push({
      node: n,
      op,
      baseNode: base,
      dbNode: fn.field("object")!,
      tableNode,
      table: table.name ?? tableNode.text(),
      methods: chain.map((c) => c.name),
      whereNode: where ? (args(where.call)[0] ?? null) : null,
      joins: chain
        .filter((c) => /Join$/.test(c.name))
        .map((c) => ({ kind: c.name, tableNode: args(c.call)[0]!, onNode: args(c.call)[1] ?? null })),
    });
  }
  return out;
}
