// Core statements: 1.x's list and keyword forms become 2.0's positional
// arguments and chained methods.
import type { SgNode } from "codemod/ast-grep";
import { code, replace } from "codemod/ast-edit";
import { argumentNodes, empty, holes, importer, methodName, receiverOf, sa1, unwrap, where, type Rewrite } from "./util.ts";

/** `select()`'s 1.x keywords, and the method each becomes. */
export const SELECT_KEYWORDS: Record<string, string> = {
  whereclause: "where",
  from_obj: "select_from",
  order_by: "order_by",
  group_by: "group_by",
  having: "having",
  limit: "limit",
  offset: "offset",
  correlate: "correlate",
  distinct: "distinct",
  use_labels: "set_label_style",
  for_update: "with_for_update",
};

const LIST_KEYWORDS = new Set(["from_obj", "order_by", "group_by"]);

/** `[a, b]` or `(a, b)` → its items; anything else is one item. */
function items(node: SgNode): SgNode[] {
  const n = unwrap(node);
  return n.is("list") || n.is("tuple") ? n.children().filter((c) => c.isNamed() && !c.is("comment")) : [node];
}

type Imports = ReturnType<typeof importer>;

/** The chained methods for 1.x keyword arguments, or a reason one has none. */
function chainFor(keywords: [string, SgNode][], hole: (n: SgNode) => string, imports: Imports): { text: string } | { error: string } {
  let text = "";
  for (const [name, value] of keywords) {
    const method = SELECT_KEYWORDS[name];
    if (!method) return { error: `\`${name}=\` has no 2.0 form` };
    const v = unwrap(value);
    if (name === "distinct") {
      if (v.is("false") || v.is("none")) continue;
      text += v.is("true") ? ".distinct()" : `.distinct(${items(value).map(hole).join(", ")})`;
    } else if (name === "use_labels") {
      if (!v.is("true")) continue;
      text += `.set_label_style(${imports.name("sqlalchemy", "LABEL_STYLE_TABLENAME_PLUS_COL")})`;
    } else if (name === "correlate") {
      if (v.is("true")) continue;
      text += v.is("false") ? ".correlate(None)" : `.correlate(${hole(value)})`;
    } else if (name === "for_update") {
      if (v.is("false") || v.is("none")) continue;
      if (!v.is("true")) return { error: "`for_update=` with a value other than True has no 2.0 form" };
      text += ".with_for_update()";
    } else {
      const args = LIST_KEYWORDS.has(name) ? items(value) : [value];
      text += `.${method}(${args.map(hole).join(", ")})`;
    }
  }
  return { text };
}

/**
 * `select([a, b], cond, order_by=[a])` → `select(a, b).where(cond).order_by(a)`.
 * Each 1.x keyword becomes its method; `use_labels=True` becomes
 * `.set_label_style(LABEL_STYLE_TABLENAME_PLUS_COL)`.
 */
function migrateSelect(st: { node: SgNode; columnNodes: SgNode[]; extraNodes: SgNode[]; optionNodes: Map<string, SgNode> }, imports: Imports): Rewrite {
  const out = empty();
  const { hole, values } = holes();
  const fn = hole(st.node.field("function")!);
  const keywords: [string, SgNode][] = [];
  if (st.extraNodes[0]) keywords.push(["whereclause", st.extraNodes[0]]);
  if (st.extraNodes[1]) keywords.push(["from_obj", st.extraNodes[1]]);
  if (st.extraNodes.length > 2) {
    out.left.push(`${where(st.node)}: select() with more than three positional arguments has no 2.0 form`);
    return out;
  }
  for (const [name, node] of st.optionNodes) keywords.push([name, node.field("value")!]);
  if (argumentNodes(st.node).some((a) => a.is("list_splat") || a.is("dictionary_splat"))) {
    out.left.push(`${where(st.node)}: select([...]) with *args or **kwargs; write it as select(*columns) by hand`);
    return out;
  }
  const chain = chainFor(keywords, hole, imports);
  if ("error" in chain) {
    out.left.push(`${where(st.node)}: select([...]) ${chain.error}`);
    return out;
  }
  out.edits.push(replace(st.node, code(`${fn}(${st.columnNodes.map(hole).join(", ")})${chain.text}`, values)));
  return out;
}

/** 1.x positional and keyword forms of insert, update and delete, and the methods they become. */
const DML_POSITIONS: Record<string, string[]> = {
  insert: ["values"],
  update: ["whereclause", "values"],
  delete: ["whereclause"],
  select: ["whereclause"],
};
const DML_METHODS: Record<string, string> = { values: "values", whereclause: "where", returning: "returning", inline: "inline", prefixes: "prefix_with" };

/**
 * `insert(t, values)`, `t.update(cond, values=v)`, `delete(t, whereclause=c)`
 * → `insert(t).values(values)`, `t.update().where(cond).values(v)`,
 * `delete(t).where(c)`.
 */
function migrateDml(st: { node: SgNode; kind: string; form: string; extraNodes: SgNode[]; optionNodes: Map<string, SgNode> }): Rewrite {
  const out = empty();
  const positions = DML_POSITIONS[st.kind]!;
  const keywords: [string, SgNode][] = st.extraNodes.map((n, i) => [positions[i] ?? "?", n]);
  for (const [name, node] of st.optionNodes) keywords.push([name, node.field("value")!]);
  if (!keywords.length) return out;
  const { hole, values } = holes();
  const head = st.form === "method" ? `${hole(receiverOf(st.node)!)}.${methodName(st.node)}()` : `${hole(st.node.field("function")!)}(${hole(argumentNodes(st.node)[0]!)})`;
  let text = head;
  for (const [name, value] of keywords) {
    const method = DML_METHODS[name];
    if (!method || name === "?") {
      out.left.push(`${where(st.node)}: ${st.kind}() with \`${name === "?" ? "an extra positional argument" : `${name}=`}\` has no 2.0 form`);
      return out;
    }
    const v = unwrap(value);
    if (name === "inline") {
      if (v.is("true")) text += ".inline()";
      continue;
    }
    const args = name === "returning" || name === "prefixes" ? items(value) : [value];
    text += `.${method}(${args.map(hole).join(", ")})`;
  }
  out.edits.push(replace(st.node, code(text, values)));
  return out;
}

/**
 * Core statements, in 2.0 form:
 *
 * - `select([a, b], cond)` → `select(a, b).where(cond)`, keywords as methods
 * - `insert(t, values)`, `update(t, cond, values)`, `delete(t, cond)` and the
 *   table-method forms (`t.select(cond)` too) → chained `.values()` and `.where()`
 * - `case([(cond, value)], else_=x)` → `case((cond, value), else_=x)`
 * - `.as_scalar()` → `.scalar_subquery()`
 * - `.apply_labels()` and a statement's `.with_labels()` → `.set_label_style(LABEL_STYLE_TABLENAME_PLUS_COL)`
 */
export function migrateStatements(root: SgNode): Rewrite {
  const out = empty();
  const model = sa1();
  const imports = importer(root);
  const statementIds = new Set<number>();
  for (const st of model.findStatements(root)) {
    statementIds.add(st.node.id());
    let r: Rewrite | null = null;
    if (st.kind === "select" && st.form === "list") r = migrateSelect(st, imports);
    else if ((st.kind === "insert" || st.kind === "update" || st.kind === "delete" || (st.kind === "select" && st.form === "method")) && (st.extraNodes.length || st.optionNodes.size)) r = migrateDml(st);
    if (r) {
      out.edits.push(...r.edits);
      out.left.push(...r.left);
    }
  }
  for (const c of model.findCases(root)) {
    if (c.form !== "list") continue;
    const { hole, values } = holes();
    const args: string[] = c.whenNodes.map(hole);
    for (const a of argumentNodes(c.node)) {
      if (c.listNode && (a.id() === c.listNode.id() || (a.is("keyword_argument") && a.field("value")?.id() === c.listNode.id()))) continue;
      args.push(hole(a));
    }
    out.edits.push(replace(c.node, code(`${hole(c.node.field("function")!)}(${args.join(", ")})`, values)));
  }
  // A statement's chain: the method's receiver is a statement, or a chain built on one.
  const onStatement = (receiver: SgNode): boolean => {
    let n: SgNode | null = unwrap(receiver);
    while (n?.is("call")) {
      if (statementIds.has(n.id())) return true;
      n = receiverOf(n) ? unwrap(receiverOf(n)!) : null;
    }
    return false;
  };
  for (const call of model.findMethodCalls(root, ["as_scalar", "apply_labels", "with_labels"])) {
    if (call.method === "as_scalar") {
      out.edits.push(replace(call.node.field("function")!.field("attribute")!, "scalar_subquery"));
      continue;
    }
    // Query.with_labels() is still there (legacy); only statements lost it.
    if (call.method === "with_labels" && !onStatement(call.receiverNode)) continue;
    const style = imports.name("sqlalchemy", "LABEL_STYLE_TABLENAME_PLUS_COL");
    out.edits.push(replace(call.node, code(`$R.set_label_style(${style})`, { R: call.receiverNode })));
  }
  out.edits.unshift(...imports.edits);
  return out;
}
