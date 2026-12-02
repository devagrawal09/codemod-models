import type { Edit, SgNode } from "codemod/ast-grep";
import { insertAfter, remove, replace } from "codemod/ast-edit";
import { usesOf, where } from "./bindings.ts";
import { columnsOf, type Column, type Table } from "./schema.ts";
import { isFunction, returned, stringValue, unwrap } from "./syntax.ts";

function columnsObjectOf(table: Table): SgNode {
  let object: SgNode | null = unwrap(table.columnsNode);
  if (isFunction(object)) object = returned(object);
  if (!object?.is("object")) throw new Error(`${where(table.columnsNode)}: the columns aren't an object literal, so they can't be edited`);
  return object;
}

/**
 * Turn a table's third argument from the deprecated object form into the
 * array form: `(t) => ({ emailIdx: index("email_idx").on(t.email) })` becomes
 * `(t) => [index("email_idx").on(t.email)]`. Index and constraint names come
 * from their own calls, so the object's keys go. No change when it already
 * returns an array.
 */
export function extraConfigToArray(table: Table): Edit[] {
  if (table.extraConfigForm !== "object") return [];
  const object = returned(table.extraConfigNode!)!;
  const items: string[] = [];
  for (const child of object.children().filter((c) => c.isNamed() && !c.is("comment"))) {
    if (!child.is("pair")) throw new Error(`${where(child)}: only \`key: value\` entries can move to the array form, not \`${child.text()}\``);
    items.push(child.field("value")!.text());
  }
  // Replace the arrow's `({ ... })` body whole, so the parentheses go too.
  let target = object;
  while (target.parent()?.is("parenthesized_expression")) target = target.parent()!;
  return [replace(target, `[${items.join(", ")}]`)];
}

/** Add a column at the end of a table's columns: `addColumn(users, "bio", 'text("bio")')`. Throws when the key exists. */
export function addColumn(table: Table, key: string, builder: string): Edit[] {
  const object = columnsObjectOf(table);
  if (columnsOf(table).some((c) => c.key === key)) throw new Error(`${where(table.node)}: ${table.name ?? "the table"} already has a column \`${key}\``);
  const members = object.children().filter((c) => c.isNamed() && !c.is("comment"));
  const last = members.at(-1);
  if (!last) return [replace(object, `{ ${key}: ${builder} }`)];
  // insertAfter writes the comma only when one already follows the last column.
  if (last.next()?.text() === ",") return [insertAfter(last, `${key}: ${builder}`)];
  return [replace(last, `${last.text()}, ${key}: ${builder}`)];
}

/**
 * Remove a column from its table. Throws when code in the workspace still
 * reads it as `<table>.<key>`, naming the first such place, or when the column
 * comes from a shared spread object.
 */
export function removeColumn(table: Table, column: Column): Edit[] {
  if (column.viaSpreadNode) throw new Error(`${where(column.node)}: \`${column.key}\` comes from \`${column.viaSpreadNode.text()}\`, shared with other tables; remove it there`);
  if (table.nameNode) {
    for (const use of usesOf(table.nameNode)) {
      const member = use.parent();
      if (member?.is("member_expression") && member.field("object")?.key() === use.key() && member.field("property")?.text() === column.key) {
        throw new Error(`${where(member)}: \`${member.text()}\` still reads the column, so it can't be removed`);
      }
    }
  }
  return [remove(column.node)];
}

/** Rename a table in the database (its first argument), keeping its const name. */
export function setTableDbName(table: Table, dbName: string): Edit[] {
  if (stringValue(table.dbNameNode) === null) throw new Error(`${where(table.dbNameNode)}: the table's name isn't a string literal`);
  return [replace(table.dbNameNode, JSON.stringify(dbName))];
}
