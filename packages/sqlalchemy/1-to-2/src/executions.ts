// Executing statements: what 2.0 runs, and where.
import type { SgNode } from "codemod/ast-grep";
import { code, freshName, replace } from "codemod/ast-edit";
import { argumentNodes, empty, holes, importer, literalText, methodName, receiverOf, sa1, unwrap, where, type Rewrite } from "./util.ts";

/** Driver-style parameters (`%s`, `%(name)s`, `?`), which `text()` doesn't read. */
const DRIVER_PARAMS = /%s|%\(\w+\)s|\?/;

/** Methods that read a result to the end, so the connection may close after them. */
const CONSUMING = new Set(["fetchall", "fetchone", "fetchmany", "first", "one", "one_or_none", "scalar", "scalar_one", "scalar_one_or_none", "all", "scalars", "mappings", "rowcount", "inserted_primary_key", "lastrowid"]);

/** Expressions that run what is inside them later, so a result read there outlives the statement. */
const DEFERRED = new Set(["lambda", "generator_expression"]);
const EAGER_COMPREHENSIONS = new Set(["list_comprehension", "set_comprehension", "dictionary_comprehension"]);

/**
 * The statement an engine execution can run inside a `with engine.begin()`
 * block, because its result is used up there: `engine.execute(x)`,
 * `rows = engine.execute(q).fetchall()`, `[dict(r) for r in engine.execute(q)]`,
 * `for row in engine.execute(q): ...`, `return engine.scalar(q)`. Null when the
 * result itself is kept or returned.
 */
function consumedIn(call: SgNode, method: string): SgNode | null {
  let value = call;
  // `execute()` gives a result, which must be read before the connection closes; `scalar()` gives a value.
  let used = method !== "execute";
  for (;;) {
    const parent = value.parent();
    if (parent?.is("attribute") && parent.field("object")?.id() === value.id()) {
      const name = parent.field("attribute")!.text();
      if (!CONSUMING.has(name)) return null;
      const next = parent.parent();
      value = next?.is("call") && next.field("function")?.id() === parent.id() ? next : parent;
      if (value === parent && !["rowcount", "inserted_primary_key", "lastrowid"].includes(name)) return null;
      used = true;
      continue;
    }
    break;
  }
  const iterated = value.parent();
  if (iterated?.is("for_statement") && iterated.field("right")?.id() === value.id()) return iterated;
  if (iterated?.is("for_in_clause") && iterated.field("right")?.id() === value.id()) {
    const comprehension = iterated.parent();
    if (!comprehension || !EAGER_COMPREHENSIONS.has(String(comprehension.kind()))) return null;
    value = comprehension;
    used = true;
  }
  for (let node = value, parent = value.parent(); parent; node = parent, parent = parent.parent()) {
    if (DEFERRED.has(String(parent.kind()))) return null;
    if (parent.is("expression_statement")) return used || node.id() === call.id() ? parent : null;
    if (parent.is("return_statement")) return used ? parent : null;
    if (String(parent.kind()).endsWith("_statement") || parent.is("block") || parent.is("module") || parent.is("decorator")) return null;
  }
  return null;
}

/** `text` as it reads one level deeper: each line after the first moved from `column` to four spaces in. */
function indented(text: string, column: number): string | null {
  const lines = text.split("\n");
  const rest = lines.slice(1);
  if (rest.some((l) => l.trim() && !l.startsWith(" ".repeat(column)))) return null;
  return [lines[0], ...rest.map((l) => (l.trim() ? `    ${l.slice(column)}` : l))].join("\n");
}

/**
 * Executions, in 2.0 form:
 *
 * - a plain SQL string → `text("...")`; on a connection with driver-style
 *   parameters (`%s`, `?`), `exec_driver_sql("...")`
 * - parameters as keyword arguments → one dict; several dicts → a list
 * - `engine.execute(...)` in a statement that uses its result up →
 *   `with engine.begin() as conn:` around that statement, run on `conn`
 * - `engine.table_names()`, `engine.has_table(t)` → `inspect(engine).get_table_names()`, `.has_table(t)`
 *
 * Leaves, with a message: bound execution (`stmt.execute()`), an engine
 * execution whose result outlives the statement, and session SQL with
 * driver-style parameters.
 */
export function migrateExecutions(root: SgNode): Rewrite {
  const out = empty();
  const model = sa1();
  const imports = importer(root);
  for (const ex of model.findExecutions(root)) {
    if (ex.receiver === "statement") {
      out.left.push(`${where(ex.node)}: \`${ex.node.text().slice(0, 60)}\` runs on the engine its metadata was bound to; 2.0 has no bound metadata, so run it with \`conn.execute(...)\``);
      continue;
    }
    if (ex.method === "exec_driver_sql") continue;
    const stmt = ex.receiver === "engine" ? consumedIn(ex.node, ex.method) : null;
    if (ex.receiver === "engine" && !stmt) {
      out.left.push(`${where(ex.node)}: \`${ex.receiverNode.text()}.${ex.method}()\` is gone in 2.0, and its result is kept past this statement; run it inside \`with ${ex.receiverNode.text()}.begin() as conn:\``);
      continue;
    }
    const { hole, values } = holes();
    let method = ex.method;
    let statement = ex.statementNode ? hole(ex.statementNode) : null;
    if (ex.statement === "string" && ex.statementNode) {
      const sql = literalText(ex.statementNode) ?? "";
      if (DRIVER_PARAMS.test(sql)) {
        if (ex.receiver === "session" || ex.method !== "execute") {
          out.left.push(`${where(ex.node)}: SQL with driver-style parameters (\`%s\`, \`?\`) runs on a connection with \`exec_driver_sql()\`; a session takes \`text()\` with \`:name\` parameters`);
          continue;
        }
        method = "exec_driver_sql";
      } else {
        statement = `${imports.name("sqlalchemy", "text")}(${statement})`;
      }
    }
    let params = ex.paramNodes.map(hole);
    if (ex.params === "kwargs") params = [`{${ex.kwargNodes.map((k) => `${JSON.stringify(k.field("name")!.text())}: ${hole(k.field("value")!)}`).join(", ")}}`];
    else if (ex.params === "multiple") params = [`[${params.join(", ")}]`];
    const rest = argumentNodes(ex.node)
      .filter((a) => a.id() !== ex.statementNode?.id() && !ex.paramNodes.some((p) => p.id() === a.id() || p.parent()?.id() === a.id()) && !ex.kwargNodes.some((k) => k.id() === a.id()))
      .map(hole);
    const args = [statement, ...params, ...rest].filter((a): a is string => a !== null).join(", ");
    const changed = method !== ex.method || statement !== (ex.statementNode ? "$H0" : null) || ex.params === "kwargs" || ex.params === "multiple";
    if (ex.receiver !== "engine") {
      if (changed) out.edits.push(replace(ex.node, code(`${hole(ex.receiverNode)}.${method}(${args})`, values)));
      continue;
    }
    if (!stmt) continue;
    const conn = freshName(root, "conn");
    // The statement with the call swapped for `conn.<method>(...)`, one level deeper.
    const column = stmt.range().start.column;
    const before = indented(stmt.text().slice(0, ex.node.range().start.index - stmt.range().start.index), column);
    const after = indented(stmt.text().slice(ex.node.range().end.index - stmt.range().start.index), column);
    if (before === null || after === null || /\$|"""|'''/.test(before + after) || ex.node.text().includes("\n")) {
      out.left.push(`${where(ex.node)}: \`${ex.receiverNode.text()}.${ex.method}()\` is gone in 2.0; run it inside \`with ${ex.receiverNode.text()}.begin() as conn:\``);
      continue;
    }
    const engine = hole(ex.receiverNode);
    out.edits.push(replace(stmt, code(`with ${engine}.begin() as ${conn}:\n    ${before}${conn}.${method}(${args})${after}`, values)));
  }
  for (const call of root.findAll({ rule: { kind: "call" } })) {
    const method = methodName(call);
    if (method !== "table_names" && method !== "has_table") continue;
    const receiver = receiverOf(call)!;
    if (model.holdsOf(receiver) !== "engine") continue;
    const inspect = imports.name("sqlalchemy", "inspect");
    const { hole, values } = holes();
    const args = argumentNodes(call).map(hole).join(", ");
    out.edits.push(replace(call, code(`${inspect}(${hole(receiver)}).${method === "table_names" ? "get_table_names" : "has_table"}(${args})`, values)));
  }
  out.edits.unshift(...imports.edits);
  return out;
}

/** Statements that change data or schema, which 1.x committed on their own. */
const WRITES = /^\s*(insert|update|delete|merge|upsert|replace|create|drop|alter|truncate|grant|revoke|copy|set)\b/i;

/**
 * `with engine.connect() as conn:` blocks that write without committing →
 * `with engine.begin() as conn:`. A 1.x connection committed each INSERT,
 * UPDATE, DELETE and DDL on its own ("autocommit"); a 2.0 connection rolls
 * them back when the block ends, so the writes would be lost. A block that
 * commits or begins a transaction itself is left as it is.
 *
 * Only for projects whose engines are all 1.x-style (no `future=True`):
 * pass `legacyEngines: false` and nothing changes.
 */
export function migrateConnectBlocks(root: SgNode, legacyEngines = true): Rewrite {
  const out = empty();
  if (!legacyEngines) return out;
  const model = sa1();
  const executions = model.findExecutions(root);
  for (const w of root.findAll({ rule: { kind: "with_statement" } })) {
    const clause = w.children().find((c) => c.is("with_clause"));
    for (const item of clause?.children().filter((c) => c.is("with_item")) ?? []) {
      const value = item.field("value");
      const as = value?.is("as_pattern") ? value : null;
      const call = as ? as.children().find((c) => c.isNamed() && !c.is("as_pattern_target")) : value;
      const target = as?.children().find((c) => c.is("as_pattern_target"))?.text();
      if (!call || !target || !unwrap(call).is("call") || methodName(unwrap(call)) !== "connect") continue;
      const receiver = receiverOf(unwrap(call))!;
      if (model.holdsOf(receiver) !== "engine") continue;
      const body = w.field("body");
      if (!body) continue;
      const own = (n: SgNode) => !!body && n.range().start.index >= body.range().start.index && n.range().end.index <= body.range().end.index;
      const usesTransaction = body.findAll({ rule: { kind: "call" } }).some((c) => {
        const m = methodName(c);
        return (m === "commit" || m === "begin" || m === "begin_nested") && receiverOf(c)?.text() === target;
      });
      if (usesTransaction) continue;
      const writes = executions.some((ex) => {
        if (!own(ex.node) || ex.receiverNode.text() !== target) return false;
        if (ex.statement === "insert" || ex.statement === "update" || ex.statement === "delete") return true;
        if (ex.statement === "string" || ex.statement === "text") {
          const sql = ex.statement === "string" ? literalText(ex.statementNode) : literalText(argumentNodes(unwrap(ex.statementNode!))[0] ?? null);
          return sql === null || WRITES.test(sql);
        }
        return ex.statement === "other";
      });
      if (!writes) continue;
      out.edits.push(replace(unwrap(call).field("function")!.field("attribute")!, "begin"));
    }
  }
  return out;
}
