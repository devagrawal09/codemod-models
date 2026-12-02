import type { Edit, SgNode } from "codemod/ast-grep";
import { remove, replace } from "codemod/ast-edit";
import { drizzle as drizzle0, type Relation, type RelationsBlock } from "@codemod-models/drizzle-0";
import { fileOf, where } from "./util.ts";

/** An exported 0.x `relations(...)` block, which becomes a 1.x relations part of the same name. */
export interface RelationsPart {
  file: string;
  /** The const it is exported as. */
  name: string;
  /** The schema key of its table. */
  table: string;
}

/** The schema key a table expression stands for: the table's const name (`users`, also for `schema.users`). */
function keyOf(node: SgNode): string {
  const table = drizzle0().tableOf(node);
  if (table?.name) return table.name;
  return node.is("member_expression") ? node.field("property")!.text() : node.text();
}

/** The exported `relations(...)` blocks of a file, for `migrateClients` to merge into the client's relations. */
export function readRelationsParts(root: SgNode): RelationsPart[] {
  return drizzle0()
    .findRelationBlocks(root)
    .filter((b) => b.name && b.exported)
    .map((b) => ({ file: fileOf(b.node), name: b.name!, table: keyOf(b.sourceNode) }));
}

/** Where each relation of a file leads: table key → relation name → target table key. Queries use it to know a `with` entry's table. */
export function readRelationTargets(root: SgNode): Record<string, Record<string, string>> {
  const out: Record<string, Record<string, string>> = {};
  for (const relation of drizzle0().findRelations(root)) {
    (out[keyOf(relation.sourceNode)] ??= {})[relation.name] = keyOf(relation.targetNode);
  }
  return out;
}

const list = (items: string[]) => (items.length === 1 ? items[0]! : `[${items.join(", ")}]`);

/**
 * One 0.x relation as a 1.x one, with its columns written out:
 * `one(users, { fields: [posts.authorId], references: [users.id] })` becomes
 * `r.one.users({ from: r.posts.authorId, to: r.users.id, optional: false })`.
 * `optional: false` keeps the 0.x type when every field is NOT NULL. A
 * relation without fields (`many(posts)`, a bare `one(users)`) takes its
 * columns from the relation back, swapped.
 */
export function relationToV1(relation: Relation, r = "r"): string {
  const model = drizzle0();
  const source = keyOf(relation.sourceNode);
  const target = keyOf(relation.targetNode);
  let from: string[];
  let to: string[];
  let optional = "";
  if (relation.fields.length) {
    from = relation.fields.map((f) => `${r}.${source}.${f}`);
    to = relation.references.map((c) => `${r}.${target}.${c}`);
    const table = model.tableOf(relation.sourceNode);
    const columns = table ? model.columnsOf(table) : [];
    const required = relation.fields.every((f) => columns.find((c) => c.key === f)?.notNull);
    if (relation.kind === "one" && required) optional = ", optional: false";
  } else {
    const back = model.oppositeOf(relation);
    if (!back?.fields.length) {
      throw new Error(`${where(relation.node)}: ${source}.${relation.name} has no fields, and ${target} declares no relation back with them${relation.relationName ? ` (relationName "${relation.relationName}")` : ""}; write its from and to by hand`);
    }
    from = back.references.map((c) => `${r}.${source}.${c}`);
    to = back.fields.map((f) => `${r}.${target}.${f}`);
  }
  return `${r}.${relation.kind}.${target}({ from: ${list(from)}, to: ${list(to)}${optional} })`;
}

/** The 1.x `defineRelationsPart(...)` call for a 0.x `relations(...)` block, keeping its tables as written. */
export function blockToV1(block: RelationsBlock, defineRelationsPart = "defineRelationsPart"): string {
  const source = keyOf(block.sourceNode);
  const tables = new Map<string, string>([[source, block.sourceNode.text()]]);
  for (const relation of block.relations) tables.set(keyOf(relation.targetNode), relation.targetNode.text());
  const tablesObject = `{ ${[...tables].map(([key, text]) => (key === text ? key : `${key}: ${text}`)).join(", ")} }`;
  if (!block.relations.length) return `${defineRelationsPart}(${tablesObject})`;
  // `r` unless a table is written through a name `r`.
  const r = [...tables.values()].some((t) => /^r\b/.test(t)) ? "rel" : "r";
  const entries = block.relations.map((relation) => `    ${relation.nameNode.text()}: ${relationToV1(relation, r)},`);
  return `${defineRelationsPart}(${tablesObject}, (${r}) => ({\n  ${source}: {\n${entries.join("\n")}\n  },\n}))`;
}

/**
 * Rewrite a file's 0.x `relations(table, ...)` blocks as 1.x relations parts
 * under the same names, and its `relations` import as `defineRelationsPart`.
 * Clients then merge the parts (see `migrateClients`). Throws, naming the
 * relation, for a relation whose columns can't be worked out.
 */
export function migrateRelations(root: SgNode): Edit[] {
  const blocks = drizzle0().findRelationBlocks(root);
  if (!blocks.length) return [];
  const edits: Edit[] = [];
  for (const block of blocks) {
    const callee = block.node.field("function")!;
    // `d.relations(...)` of a namespace import keeps its namespace.
    const name = callee.is("member_expression") ? `${callee.field("object")!.text()}.defineRelationsPart` : "defineRelationsPart";
    edits.push(replace(block.node, blockToV1(block, name)));
  }
  edits.push(...relationsImportToV1(root));
  return edits;
}

/** `import { relations } from "drizzle-orm"` → `import { defineRelationsPart } from "drizzle-orm"`. */
function relationsImportToV1(root: SgNode): Edit[] {
  const edits: Edit[] = [];
  const imported = new Set<string>();
  const specifiers: SgNode[] = [];
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    if (statement.field("source")?.text().slice(1, -1) !== "drizzle-orm") continue;
    for (const specifier of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = specifier.field("name")!.text();
      imported.add(name);
      if (name === "relations") specifiers.push(specifier);
    }
  }
  for (const specifier of specifiers) {
    edits.push(imported.has("defineRelationsPart") ? remove(specifier) : replace(specifier, "defineRelationsPart"));
  }
  return edits;
}
