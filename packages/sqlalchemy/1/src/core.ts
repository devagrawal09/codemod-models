// Core: tables, metadata, statements (select, insert, update, delete, text), case.
import type { SgNode } from "codemod/ast-grep";
import { apiOf, calleeOf } from "./bindings.ts";
import { readColumnCall } from "./models.ts";
import { argsOf, assignmentOf, boolValue, methodName, nextInChain, receiverOf, stringValue, unwrap } from "./syntax.ts";

export interface TableColumn extends ReturnType<typeof readColumnCall> {
  node: SgNode;
  /** The column's name (its first argument). */
  name: string | null;
}

export interface Table {
  /** The `Table(...)` call. */
  node: SgNode;
  /** The table's name in the database. */
  name: string | null;
  /** The variable it is assigned to, or null. */
  nameNode: SgNode | null;
  metadataNode: SgNode | null;
  columns: TableColumn[];
  /** `autoload=True` as written. */
  autoload: boolean;
  autoloadNode: SgNode | null;
  autoloadWithNode: SgNode | null;
  schema: string | null;
  options: Map<string, SgNode>;
  optionNodes: Map<string, SgNode>;
}

/** `Table("users", metadata, Column(...), ...)` calls in `node`'s subtree. */
export function findTables(node: SgNode): Table[] {
  const out: Table[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    if (calleeOf(call)?.name !== "Table") continue;
    const args = argsOf(call);
    const columns: TableColumn[] = [];
    for (const arg of args.positional.slice(2)) {
      const c = unwrap(arg);
      if (c.is("call") && calleeOf(c)?.name === "Column") columns.push({ node: c, name: stringValue(argsOf(c).positional[0]), ...readColumnCall(c) });
    }
    out.push({
      node: call,
      name: stringValue(args.positional[0]),
      nameNode: assignmentOf(call)?.nameNode ?? null,
      metadataNode: args.positional[1] ?? null,
      columns,
      autoload: boolValue(args.keywords.get("autoload")) === true,
      autoloadNode: args.keywordNodes.get("autoload") ?? null,
      autoloadWithNode: args.keywords.get("autoload_with") ?? null,
      schema: stringValue(args.keywords.get("schema")),
      options: args.keywords,
      optionNodes: args.keywordNodes,
    });
  }
  return out;
}

export interface MetaData {
  /** The `MetaData(...)` call. */
  node: SgNode;
  nameNode: SgNode | null;
  /** `bind=` (or the first argument, its 1.x position), or null. */
  bindNode: SgNode | null;
  /** The `bind=` keyword argument node, to remove it. */
  bindArgumentNode: SgNode | null;
  schema: string | null;
  namingConventionNode: SgNode | null;
}

/** `MetaData(...)` calls in `node`'s subtree. */
export function findMetadata(node: SgNode): MetaData[] {
  const out: MetaData[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    if (calleeOf(call)?.name !== "MetaData") continue;
    const args = argsOf(call);
    out.push({
      node: call,
      nameNode: assignmentOf(call)?.nameNode ?? null,
      bindNode: args.keywords.get("bind") ?? args.positional[0] ?? null,
      bindArgumentNode: args.keywordNodes.get("bind") ?? args.positional[0] ?? null,
      schema: stringValue(args.keywords.get("schema")),
      namingConventionNode: args.keywords.get("naming_convention") ?? null,
    });
  }
  return out;
}

export type StatementKind = "select" | "insert" | "update" | "delete" | "text" | "exists" | "union";

export interface Statement {
  /** The constructing call: `select(...)`, `insert(t)`, `t.insert()`, `text("...")`. */
  node: SgNode;
  kind: StatementKind;
  /**
   * How it is built: `"function"` (`select(a, b)`), `"list"` (`select([a, b])`, the 1.x
   * column list), or `"method"` (`users.select()`, `users.insert()`).
   */
  form: "function" | "list" | "method";
  /** The columns or entities a select names; the table for insert, update and delete. */
  columnNodes: SgNode[];
  /** For `"method"`, the table it is called on. */
  tableNode: SgNode | null;
  /** Keyword arguments: `whereclause`, `from_obj`, `order_by`, `values`, `bind`... */
  options: Map<string, SgNode>;
  optionNodes: Map<string, SgNode>;
  /** Positional arguments after the columns (the 1.x `whereclause`, `values`), in order. */
  extraNodes: SgNode[];
  /** Methods chained onto it: `.where(...)`, `.order_by(...)`. */
  chain: { method: string; node: SgNode }[];
  /** For `text("...")`, the SQL when it is a literal. */
  sql: string | null;
}

const STATEMENT_FUNCTIONS: Record<string, StatementKind> = {
  select: "select",
  insert: "insert",
  update: "update",
  delete: "delete",
  text: "text",
  exists: "exists",
  union: "union",
  union_all: "union",
};

const TABLE_METHODS: Record<string, StatementKind> = { select: "select", insert: "insert", update: "update", delete: "delete" };

/** Statement constructions in `node`'s subtree: `select`, `insert`, `update`, `delete`, `text`, `exists`, `union`. */
export function findStatements(node: SgNode, isTable?: (expr: SgNode) => boolean): Statement[] {
  const out: Statement[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const api = calleeOf(call);
    const args = argsOf(call);
    let statement: Statement | null = null;
    if (api && STATEMENT_FUNCTIONS[api.name] && /^sqlalchemy(\.(sql|future|sql\.expression|dialects\.\w+))?$/.test(api.module)) {
      const kind = STATEMENT_FUNCTIONS[api.name]!;
      const first = args.positional[0] ? unwrap(args.positional[0]) : null;
      const list = kind === "select" && !!first && (first.is("list") || first.is("tuple"));
      const columnNodes = list ? first!.children().filter((c) => c.isNamed() && !c.is("comment")) : kind === "select" ? args.positional : first ? [first] : [];
      statement = {
        node: call,
        kind,
        form: list ? "list" : "function",
        columnNodes: kind === "text" ? [] : columnNodes,
        tableNode: null,
        options: args.keywords,
        optionNodes: args.keywordNodes,
        extraNodes: list ? args.positional.slice(1) : kind === "select" ? [] : args.positional.slice(1),
        chain: [],
        sql: kind === "text" ? stringValue(first) : null,
      };
    } else if (!api) {
      const method = methodName(call);
      const receiver = receiverOf(call);
      if (method && TABLE_METHODS[method] && receiver && isTableExpr(receiver, isTable)) {
        statement = {
          node: call,
          kind: TABLE_METHODS[method]!,
          form: "method",
          columnNodes: [],
          tableNode: receiver,
          options: args.keywords,
          optionNodes: args.keywordNodes,
          extraNodes: args.positional,
          chain: [],
          sql: null,
        };
      }
    }
    if (!statement) continue;
    for (let next = nextInChain(call); next; next = nextInChain(next.call)) statement.chain.push({ method: next.method, node: next.call });
    out.push(statement);
  }
  return out;
}

/** Whether an expression is a Core table: a `Table(...)` assigned to the name, `Model.__table__`, or what `isTable` says. */
function isTableExpr(expr: SgNode, isTable?: (expr: SgNode) => boolean): boolean {
  const e = unwrap(expr);
  if (e.is("attribute") && e.field("attribute")?.text() === "__table__") return true;
  if (e.is("call") && calleeOf(e)?.name === "Table") return true;
  if (isTable?.(e)) return true;
  if (e.is("identifier")) {
    const root = e.getRoot().root();
    for (const a of root.findAll({ rule: { kind: "assignment" } })) {
      const left = a.field("left");
      const right = a.field("right");
      if (left?.text() === e.text() && right && unwrap(right).is("call") && calleeOf(unwrap(right))?.name === "Table") return true;
    }
  }
  return false;
}

export interface Case {
  /** The `case(...)` call. */
  node: SgNode;
  /** `"list"`: the 1.x `case([(cond, value), ...])`; `"positional"`: `case((cond, value), ...)`; `"dict"`: `case({...}, value=x)`. */
  form: "list" | "positional" | "dict";
  /** The `(condition, value)` tuples (or the dict). */
  whenNodes: SgNode[];
  /** The list node of the `"list"` form. */
  listNode: SgNode | null;
  elseNode: SgNode | null;
  valueNode: SgNode | null;
}

/** `case(...)` calls in `node`'s subtree. */
export function findCases(node: SgNode): Case[] {
  const out: Case[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    if (calleeOf(call)?.name !== "case") continue;
    const args = argsOf(call);
    const first = args.positional[0] ? unwrap(args.positional[0]) : null;
    const whens = args.keywords.get("whens") ? unwrap(args.keywords.get("whens")!) : null;
    const listNode = first?.is("list") ? first : whens?.is("list") ? whens : null;
    const form = listNode ? "list" : first?.is("dictionary") || whens?.is("dictionary") ? "dict" : "positional";
    out.push({
      node: call,
      form,
      whenNodes: listNode ? listNode.children().filter((c) => c.isNamed() && !c.is("comment")) : form === "dict" ? [first ?? whens!] : args.positional,
      listNode,
      elseNode: args.keywords.get("else_") ?? null,
      valueNode: args.keywords.get("value") ?? null,
    });
  }
  return out;
}

/** Calls of a deprecated statement method in `node`'s subtree: `.as_scalar()`, `.apply_labels()`, `.with_labels()`... */
export function findMethodCalls(node: SgNode, methods: readonly string[], accept?: (receiver: SgNode) => boolean): { node: SgNode; method: string; receiverNode: SgNode }[] {
  const out: { node: SgNode; method: string; receiverNode: SgNode }[] = [];
  for (const call of node.findAll({ rule: { kind: "call" } })) {
    const method = methodName(call);
    const receiver = receiverOf(call);
    if (!method || !receiver || !methods.includes(method)) continue;
    if (apiOf(call.field("function")!)) continue; // a module function, not a method
    if (accept && !accept(receiver)) continue;
    out.push({ node: call, method, receiverNode: receiver });
  }
  return out;
}
