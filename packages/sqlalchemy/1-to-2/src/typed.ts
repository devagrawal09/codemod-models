// Optional: the 2.0 typed declarative style and select(), through the 2.x
// model's edits. Both read 1.x code that already runs on 2.0.
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";
import { sqlalchemy as sqlalchemy2, type Model, type TypedOptions } from "@codemod-models/sqlalchemy-2";
import { empty, importer, relativeMessage, type Rewrite } from "./util.ts";

const sa2 = () => sqlalchemy2({ checkVersion: false });

const read = new Map<string, Map<string, Model>>();

/** The mapped classes of these files, by name, for relationships to find their targets. Read once for the same files. */
export function modelsByName(paths: readonly string[]): Map<string, Model> {
  const key = paths.join("\n");
  const hit = read.get(key);
  if (hit) return hit;
  const out = new Map<string, Model>();
  read.set(key, out);
  for (const path of paths) {
    const root = parse({ path, text: files.read(path), language: "python" }).root();
    for (const m of sa2().findModels(root)) out.set(m.name, m);
  }
  return out;
}

/**
 * `x = Column(Integer, ...)` → `x: Mapped[int] = mapped_column(Integer, ...)`
 * and `rel = relationship("User")` → `rel: Mapped["User"] = relationship("User")`,
 * in each mapped class of the file. A column or relationship the 2.x model
 * can't type is left, with its message; the rest of the class is typed.
 * `types` names the Python type of custom column types, by the type's name:
 * `{ GUID: "uuid:UUID" }` (imported from uuid) or `{ JSONText: "dict" }`.
 */
export function migrateTyped(root: SgNode, models: ReadonlyMap<string, Model>, options: TypedOptions = {}, types: Readonly<Record<string, string>> = {}): Rewrite {
  const out = empty();
  const model = sa2();
  const imports = importer(root);
  // `types: { GUID: "uuid:UUID" }` types `Column(GUID)` as `Mapped[UUID]`, importing UUID from uuid.
  const typeFor = (column: { typeNode: SgNode | null }): string | null => {
    if (!column.typeNode) return null;
    const written = column.typeNode.text().replace(/\(.*$/s, "");
    const given = types[written] ?? types[written.split(".").at(-1)!];
    if (!given) return null;
    const [module, name] = given.includes(":") ? given.split(":") : [null, given];
    return module ? imports.name(module, name!) : given;
  };
  options = { ...options, typeFor: options.typeFor ?? typeFor };
  for (const m of model.findModels(root)) {
    if (m.kind === "base") continue;
    for (const column of model.columnsOf(m)) {
      if (column.node.getRoot().filename() !== root.getRoot().filename() || column.node.range().start.index < m.node.range().start.index || column.node.range().end.index > m.node.range().end.index) continue;
      try {
        out.edits.push(...model.toMappedColumn(column, options));
      } catch (error) {
        out.left.push(relativeMessage(error));
      }
    }
    for (const rel of model.relationshipsOf(m)) {
      if (rel.node.range().start.index < m.node.range().start.index || rel.node.range().end.index > m.node.range().end.index) continue;
      try {
        out.edits.push(...model.toMappedRelationship(m, rel, models, options));
      } catch (error) {
        out.left.push(relativeMessage(error));
      }
    }
  }
  out.edits.unshift(...imports.edits);
  return out;
}

/**
 * `session.query(User).filter(...).all()` → `session.scalars(select(User).where(...)).all()`,
 * for each query run where it is built. A query kept or passed on, or using a
 * method `select()` has no form of, is left with its message.
 */
export function migrateSelect(root: SgNode): Rewrite {
  const out = empty();
  const model = sa2();
  const queries = model.findQueries(root);
  // A query inside another query's arguments (a subquery) moves with the outer one.
  const inside = (q: (typeof queries)[number]) =>
    queries.some((o) => o !== q && o.node.range().start.index <= q.node.range().start.index && o.node.range().end.index >= q.node.range().end.index);
  for (const query of queries) {
    if (!query.terminal) continue;
    if (inside(query)) continue;
    try {
      out.edits.push(...model.queryToSelect(query));
    } catch (error) {
      out.left.push(relativeMessage(error));
    }
  }
  return out;
}
