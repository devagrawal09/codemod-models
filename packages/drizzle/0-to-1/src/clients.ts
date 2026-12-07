import { type Edit, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { ensureImport, replace } from "codemod/ast-edit";
import { drizzle as drizzle0, type Client } from "@codemod-models/drizzle-0";
import type { RelationsPart } from "./relations.ts";
import { fileOf, members, namespaceModule, unwrap, where } from "./util.ts";

/** The casing a file's 0.x clients set (`drizzle(client, { casing: "snake_case" })`), for `migrateCasing`. */
export function readCasings(root: SgNode): ("snake_case" | "camelCase")[] {
  return drizzle0()
    .findClients(root)
    .map((c) => c.casing)
    .filter((c): c is "snake_case" | "camelCase" => c === "snake_case" || c === "camelCase");
}

function partNamed(node: SgNode, parts: readonly RelationsPart[]): RelationsPart | null {
  let definition: SgNode = node;
  try {
    definition = symbols(fileOf(node).endsWith(".tsx") ? "tsx" : "typescript").definition.get(node)?.[0]?.node ?? node;
  } catch {
    // Without symbols, only a part declared in this file is found.
  }
  return parts.find((p) => p.name === definition.text() && p.file === fileOf(definition)) ?? null;
}

/** The parts `schema` brings in, as spreads: `...schema.usersRelations` for a namespace import, `...usersRelations` for a name. */
function partSpreads(schema: SgNode, parts: readonly RelationsPart[], seen = new Set<string>()): string[] {
  const n = unwrap(schema);
  if (seen.has(n.key())) return [];
  seen.add(n.key());
  if (n.is("identifier") || n.is("shorthand_property_identifier")) {
    const module = namespaceModule(n, n.text());
    if (module) {
      return parts.filter((p) => {
        try {
          const found = n.getRoot().resolveExport(module, p.name);
          return !!found && fileOf(found.node) === p.file;
        } catch {
          return false;
        }
      }).map((p) => `...${n.text()}.${p.name}`);
    }
    if (partNamed(n, parts)) return [`...${n.text()}`];
    // A const holding the schema object: follow it.
    let definition: SgNode | null = null;
    try {
      definition = symbols(fileOf(n).endsWith(".tsx") ? "tsx" : "typescript").definition.get(n)?.[0]?.node ?? null;
    } catch {
      definition = null;
    }
    const declarator = definition?.parent();
    const value = declarator?.is("variable_declarator") ? declarator.field("value") : null;
    return value ? partSpreads(value, parts, seen) : [];
  }
  if (n.is("object")) {
    return members(n).flatMap((m) => {
      if (m.is("spread_element")) return partSpreads(m.child(1)!, parts, seen);
      if (m.is("shorthand_property_identifier")) return partSpreads(m, parts, seen);
      if (m.is("pair")) return partSpreads(m.field("value")!, parts, seen);
      return [];
    });
  }
  return [];
}

/**
 * The 1.x `relations` value for a 0.x `schema`: `defineRelations(schema)`
 * for the tables, with the relations parts the schema brings in spread
 * over it, so `db.query` keeps every table and relation.
 */
export function relationsFor(schema: SgNode, parts: readonly RelationsPart[], defineRelations = "defineRelations"): string {
  const spreads = partSpreads(schema, parts);
  const all = `${defineRelations}(${schema.text()})`;
  return spreads.length ? `{ ...${all}, ${spreads.join(", ")} }` : all;
}

/**
 * Rewrite a file's 0.x clients for 1.x: `schema` becomes `relations` (see
 * `relationsFor`), `casing` goes (`migrateCasing` moves it to the tables),
 * and `drizzle(client, config)` becomes `drizzle({ client, ...config })`,
 * since 1.x takes a driver client only in the config. `parts` are the
 * relations parts `migrateRelations` makes, from `readRelationsParts` of
 * every file.
 */
export function migrateClients(root: SgNode, parts: readonly RelationsPart[]): Edit[] {
  const clients = drizzle0().findClients(root).filter((c) => c.schemaNode || c.casingNode || (c.form === "positional" && c.clientNode));
  if (!clients.length) return [];
  const edits: Edit[] = [];
  let defineRelations: string | null = null;
  for (const client of clients) {
    const entries = configEntries(client);
    if (client.schemaNode) {
      if (!defineRelations) {
        const imported = ensureImport(root, { from: "drizzle-orm", name: "defineRelations" });
        defineRelations = imported.name;
        if (imported.edit) edits.push(imported.edit);
      }
      entries.push(`relations: ${relationsFor(client.schemaNode, parts, defineRelations)}`);
    }
    const config = `{ ${entries.join(", ")} }`;
    if (client.form === "positional" && client.clientNode) {
      const callee = client.node.field("function")!.text();
      edits.push(replace(client.node, `${callee}({ client: ${client.clientNode.text()}${entries.length ? `, ${entries.join(", ")}` : ""} })`));
    } else if (client.configNode) {
      edits.push(replace(client.configNode, config));
    } else {
      throw new Error(`${where(client.node)}: expected a config object`);
    }
  }
  return edits;
}

/** The config's entries as written, without `schema` and `casing`. */
function configEntries(client: Client): string[] {
  if (!client.configNode) return [];
  const dropped = [client.schemaNode, client.casingNode].filter((n): n is SgNode => !!n);
  // A value node, or a shorthand `{ schema }` that is the member itself.
  const isDropped = (m: SgNode) => dropped.some((n) => n.key() === m.key() || (m.is("pair") && m.field("value")?.key() === n.key()));
  return members(client.configNode).filter((m) => !isDropped(m)).map((m) => m.text());
}
