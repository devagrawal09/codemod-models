// Edits on declarative classes. Each returns the edits and throws, naming the
// place, when the change can't be made safely.
import type { Edit } from "codemod/ast-grep";
import { insertAfter, remove, replace } from "codemod/ast-edit";
import { columnsOf, relationshipsOf, type Column, type Model } from "./models.ts";
import { classStatements, stringValue, where } from "./syntax.ts";

function lastMember(model: Model) {
  const body = classStatements(model.node);
  const last = body.at(-1);
  if (!last) throw new Error(`${where(model.node)}: ${model.name} has an empty body`);
  // classStatements unwraps expression statements; insert after the statement itself.
  return last.parent()?.is("expression_statement") ? last.parent()! : last;
}

/** Add `key = <code>` at the end of a class's body: `addColumn(user, "bio", "Column(Text)")`. Throws when the class has the key. */
export function addColumn(model: Model, key: string, code: string): Edit[] {
  if (columnsOf(model).some((c) => c.key === key) || relationshipsOf(model).some((r) => r.key === key)) {
    throw new Error(`${where(model.node)}: ${model.name} already has \`${key}\``);
  }
  const last = lastMember(model);
  return [insertAfter(last, `${key} = ${code}`)];
}

/** Add `key = relationship(...)` at the end of a class's body. Throws when the class has the key. */
export function addRelationship(model: Model, key: string, code: string): Edit[] {
  return addColumn(model, key, code);
}

/**
 * Remove a column from its class. Throws when code in the class's file still
 * reads it as `<Class>.<key>`, naming the first place.
 */
export function removeColumn(model: Model, column: Column): Edit[] {
  const root = model.node.getRoot().root();
  for (const attr of root.findAll({ rule: { kind: "attribute" } })) {
    if (attr.field("object")?.text() === model.name && attr.field("attribute")?.text() === column.key) {
      throw new Error(`${where(attr)}: \`${attr.text()}\` still reads the column, so it can't be removed`);
    }
  }
  const stmt = column.node.parent()?.is("expression_statement") ? column.node.parent()! : column.node;
  return [remove(stmt)];
}

/** Rename the table a class maps to (`__tablename__`), keeping the class's name. */
export function setTableName(model: Model, name: string): Edit[] {
  if (!model.tableNameNode || stringValue(model.tableNameNode) === null) {
    throw new Error(`${where(model.node)}: ${model.name} has no \`__tablename__\` string to rename`);
  }
  return [replace(model.tableNameNode, JSON.stringify(name))];
}
