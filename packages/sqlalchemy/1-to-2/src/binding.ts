// Bound metadata, reflection, and the engine and session options 2.0 removed.
import type { SgNode } from "codemod/ast-grep";
import { code, remove, replace } from "codemod/ast-edit";
import { argumentNodes, empty, holes, keyword, methodName, receiverOf, sa1, unwrap, where, type Rewrite } from "./util.ts";

/** `create_engine()` options 2.0 rejects that changed nothing on Python 3, so they go. */
export const REMOVED_ENGINE_OPTIONS = ["future", "convert_unicode", "encoding"];

/** The call with `name=value` added to its arguments. */
function addKeyword(call: SgNode, text: string): ReturnType<typeof replace> {
  const { hole, values } = holes();
  const args = [...argumentNodes(call).map(hole), text];
  return replace(call, code(`${hole(call.field("function")!)}(${args.join(", ")})`, values));
}

/**
 * Binding and options, in 2.0 form:
 *
 * - `MetaData(bind=engine)` → `MetaData()`, and in the same file
 *   `metadata.create_all()`, `.drop_all()`, `.reflect()` get `bind=engine`
 * - `Table(..., autoload=True)` → `autoload_with=` the engine it read from
 *   (its metadata's bind), or just without `autoload` when it has `autoload_with`
 * - `create_engine(..., future=True)` and the Python 2 options
 *   (`convert_unicode`, `encoding`) → without them
 * - `sessionmaker(future=True, autocommit=False)`, `Session(...)` → without them
 *
 * Leaves, with a message: `autocommit=True` sessions, `future=False`,
 * `begin(subtransactions=True)`, and autoloads whose engine isn't known.
 */
export function migrateBinding(root: SgNode): Rewrite {
  const out = empty();
  const model = sa1();
  const binds = new Map<string, SgNode>();
  for (const md of model.findMetadata(root)) {
    if (!md.bindNode || !md.bindArgumentNode) continue;
    const bind = unwrap(md.bindNode);
    out.edits.push(remove(md.bindArgumentNode));
    if (bind.is("none")) continue;
    if (!md.nameNode || !(bind.is("identifier") || bind.is("attribute"))) {
      out.left.push(`${where(md.node)}: MetaData was bound to \`${bind.text()}\`; pass it as \`bind=\` to create_all(), reflect() and drop_all()`);
      continue;
    }
    binds.set(md.nameNode.text(), bind);
  }
  for (const call of root.findAll({ rule: { kind: "call" } })) {
    const method = methodName(call);
    if (method !== "create_all" && method !== "drop_all" && method !== "reflect") continue;
    const receiver = receiverOf(call)!.text();
    const bind = binds.get(receiver);
    if (!bind || keyword(call, "bind") || argumentNodes(call).some((a) => !a.is("keyword_argument"))) continue;
    out.edits.push(addKeyword(call, `bind=${bind.text()}`));
  }
  for (const t of model.findTables(root)) {
    if (!t.autoloadNode) continue;
    if (t.autoloadWithNode) {
      out.edits.push(remove(t.autoloadNode));
      continue;
    }
    const bind = t.metadataNode ? binds.get(t.metadataNode.text()) : undefined;
    if (!t.autoload) out.edits.push(remove(t.autoloadNode));
    else if (bind) out.edits.push(replace(t.autoloadNode.field("name")!, "autoload_with"), replace(t.autoloadNode.field("value")!, bind.text()));
    else out.left.push(`${where(t.node)}: \`autoload=True\` reads from the metadata's engine, which 2.0 doesn't have; write \`autoload_with=engine\``);
  }
  for (const e of model.findEngines(root)) {
    for (const name of REMOVED_ENGINE_OPTIONS) {
      const node = e.optionNodes.get(name);
      if (!node) continue;
      const value = unwrap(node.field("value")!);
      if (name === "future" && !value.is("true")) {
        out.left.push(`${where(node)}: \`future=${value.text()}\` asks for 1.x behavior, which 2.0 doesn't have`);
        continue;
      }
      out.edits.push(remove(node));
    }
  }
  for (const f of model.findSessionFactories(root)) {
    const future = f.optionNodes.get("future");
    if (future) {
      if (unwrap(future.field("value")!).is("true")) out.edits.push(remove(future));
      else out.left.push(`${where(future)}: \`future=${future.field("value")!.text()}\` asks for 1.x behavior, which 2.0 doesn't have`);
    }
    const autocommit = f.optionNodes.get("autocommit");
    if (autocommit) {
      if (f.autocommit === false) out.edits.push(remove(autocommit));
      else out.left.push(`${where(autocommit)}: 2.0 sessions have no autocommit mode; begin transactions with \`session.begin()\` or commit with \`session.commit()\``);
    }
  }
  for (const call of root.findAll({ rule: { kind: "call" } })) {
    if (methodName(call) !== "begin") continue;
    const sub = keyword(call, "subtransactions");
    if (!sub) continue;
    if (unwrap(sub).is("false")) continue;
    out.left.push(`${where(call)}: \`begin(subtransactions=True)\` is gone in 2.0; use \`begin_nested()\` for a savepoint, or let the outer transaction cover it`);
  }
  return out;
}
