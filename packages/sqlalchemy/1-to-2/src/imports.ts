// Names that moved or were removed: sqlalchemy.ext.declarative's ORM
// functions now live in sqlalchemy.orm; relation() and eagerload() are gone.
import type { SgNode } from "codemod/ast-grep";
import { code, replace } from "codemod/ast-edit";
import { empty, sa1, where, type Rewrite } from "./util.ts";

/** What `sqlalchemy.ext.declarative` exports that 2.0 has in `sqlalchemy.orm`. */
export const MOVED_TO_ORM = new Set(["declarative_base", "as_declarative", "declared_attr", "DeclarativeMeta", "synonym_for", "has_inherited_table"]);

/** 1.x names 2.0 removed, and the name that does the same. */
export const RENAMED: Record<string, string> = { relation: "relationship", eagerload: "joinedload" };

/** Names 2.0 renamed in a module: 1.4's legacy result classes, and a utility class model code imports for type hints. */
export const RENAMED_IN: Record<string, Record<string, string>> = {
  sqlalchemy: RENAMED,
  "sqlalchemy.orm": RENAMED,
  "sqlalchemy.engine": { LegacyRow: "Row", LegacyCursorResult: "CursorResult" },
  "sqlalchemy.util": { ImmutableProperties: "ReadOnlyProperties" },
  "sqlalchemy.util._collections": { ImmutableProperties: "ReadOnlyProperties" },
};

function importedNames(stmt: SgNode, moduleNode: SgNode): { node: SgNode; name: string; alias: string | null }[] {
  const out: { node: SgNode; name: string; alias: string | null }[] = [];
  for (const item of stmt.children()) {
    if (item.id() === moduleNode.id()) continue;
    if (item.is("dotted_name")) out.push({ node: item, name: item.text(), alias: null });
    else if (item.is("aliased_import")) out.push({ node: item, name: item.field("name")!.text(), alias: item.field("alias")?.text() ?? null });
  }
  return out;
}

const itemText = (i: { name: string; alias: string | null }, name = i.name) => (i.alias ? `${name} as ${i.alias}` : name);

/**
 * `from sqlalchemy.ext.declarative import declarative_base` →
 * `from sqlalchemy.orm import declarative_base`; an import that also names
 * what stays there (`ConcreteBase`, `DeferredReflection`) is split in two.
 * `relation()` → `relationship()`, `eagerload()` → `joinedload()`, `LegacyRow` →
 * `Row`, `ImmutableProperties` → `ReadOnlyProperties`, in the
 * import and at each use.
 */
export function migrateImports(root: SgNode): Rewrite {
  const out = empty();
  const { apiOf } = sa1();
  const renamedImports = new Set<string>();
  for (const stmt of root.findAll({ rule: { kind: "import_from_statement" } })) {
    const moduleNode = stmt.field("module_name");
    const module = moduleNode?.text();
    if (!moduleNode || !module) continue;
    const items = importedNames(stmt, moduleNode);
    if (module === "sqlalchemy.ext.declarative") {
      const moved = items.filter((i) => MOVED_TO_ORM.has(i.name));
      const stays = items.filter((i) => !MOVED_TO_ORM.has(i.name));
      if (!moved.length) continue;
      if (!stays.length) out.edits.push(replace(moduleNode, "sqlalchemy.orm"));
      else {
        out.edits.push(
          replace(
            stmt,
            code(`from sqlalchemy.orm import ${moved.map((i) => itemText(i)).join(", ")}\nfrom sqlalchemy.ext.declarative import ${stays.map((i) => itemText(i)).join(", ")}`),
          ),
        );
      }
      continue;
    }
    const names = RENAMED_IN[module];
    if (!names) continue;
    const renamed = items.filter((i) => names[i.name]);
    if (!renamed.length) continue;
    // `from sqlalchemy.orm import relation, relationship` keeps one relationship.
    const already = new Set(items.filter((i) => !i.alias).map((i) => i.name));
    const kept: string[] = [];
    for (const i of items) {
      const to = names[i.name];
      if (!to) kept.push(itemText(i));
      else if (i.alias) kept.push(itemText(i, to));
      else {
        renamedImports.add(i.name);
        if (!already.has(to)) {
          kept.push(to);
          already.add(to);
        }
      }
    }
    out.edits.push(replace(stmt, code(`from ${module} import ${kept.join(", ")}`)));
  }
  // Uses: `relation(...)`, `orm.relation(...)`, `sa.orm.eagerload(...)`, and names imported from a module above.
  const renamedLocal = new Map<string, string>();
  for (const stmt of root.findAll({ rule: { kind: "import_from_statement" } })) {
    const names = RENAMED_IN[stmt.field("module_name")?.text() ?? ""];
    if (names) for (const i of importedNames(stmt, stmt.field("module_name")!)) if (!i.alias && names[i.name]) renamedLocal.set(i.name, names[i.name]);
  }
  for (const node of root.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "attribute" }] } })) {
    if (node.ancestors().some((a) => a.is("import_from_statement") || a.is("import_statement"))) continue;
    const parent = node.parent();
    if (node.is("identifier") && parent?.is("attribute") && parent.field("attribute")?.id() === node.id()) continue;
    if (node.is("identifier") && parent?.is("keyword_argument") && parent.field("name")?.id() === node.id()) continue;
    if (node.is("identifier") && renamedLocal.has(node.text()) && !RENAMED[node.text()]) {
      out.edits.push(replace(node, renamedLocal.get(node.text())!));
      continue;
    }
    const api = apiOf(node);
    const to = api ? RENAMED[api.name] : undefined;
    if (!api || !to || !/^sqlalchemy(\.orm)?$/.test(api.module)) continue;
    if (node.is("identifier")) {
      if (renamedImports.has(node.text())) out.edits.push(replace(node, to));
    } else if (node.field("attribute")?.text() === api.name) {
      out.edits.push(replace(node.field("attribute")!, to));
    } else {
      out.left.push(`${where(node)}: \`${node.text()}\` is removed in 2.0; use ${to}`);
    }
  }
  return out;
}
