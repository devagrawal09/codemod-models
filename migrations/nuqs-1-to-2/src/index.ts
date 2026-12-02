import type { SgNode } from "codemod/ast-grep";
import { ensureImport, remove, replace } from "codemod/ast-edit";
import type { CommitChange } from "codemod/workflow";
import { nuqs as nuqs1 } from "@codemod-models/nuqs-1";

const QUERY_TYPE_NAMES: Record<string, string> = {
  string: "parseAsString",
  integer: "parseAsInteger",
  float: "parseAsFloat",
  boolean: "parseAsBoolean",
  timestamp: "parseAsTimestamp",
  isoDateTime: "parseAsIsoDateTime",
  array: "parseAsArrayOf",
  stringEnum: "parseAsStringEnum",
  stringLiteral: "parseAsStringLiteral",
  numberLiteral: "parseAsNumberLiteral",
  json: "parseAsJson",
};

/**
 * `queryTypes.integer` becomes `parseAsInteger` (imported from `nuqs`), for
 * every `queryTypes` member under `node`. Leaves the `queryTypes` import for
 * `pruneImports`-style cleanup by the caller.
 */
export function migrateQueryTypes(node: SgNode): CommitChange[] {
  if (!node.text().includes("queryTypes")) return [];
  // The manifest may already declare nuqs 2 when this runs, and files outside
  // any nuqs package are in scope too; only nuqs 1's own exports match.
  const { apiOf } = nuqs1({ checkVersion: false });
  const edits: CommitChange[] = [];
  for (const member of node.findAll({ rule: { kind: "member_expression" } })) {
    if (apiOf(member.field("object"))?.name !== "queryTypes") continue;
    const property = member.field("property")?.text() ?? "";
    const target = QUERY_TYPE_NAMES[property];
    if (!target) {
      throw new Error(`${member.getRoot().relativeFilename()}:${member.range().start.line + 1}: queryTypes.${property} has no 2.x parser`);
    }
    const { name, edit } = ensureImport(member, { from: "nuqs", name: target });
    if (edit) edits.push(edit);
    edits.push(replace(member, name));
  }
  return dedupe(edits);
}

/**
 * Imports from `nuqs/parsers` (removed in 2) move to `nuqs/server`,
 * which exports the same parsers and is safe on the server. The `queryTypes`
 * specifier is dropped from the moved import (run `migrateQueryTypes` too).
 */
export function migrateParsersImport(node: SgNode): CommitChange[] {
  const edits: CommitChange[] = [];
  for (const statement of node.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (!source || unquote(source.text()) !== "nuqs/parsers") continue;
    const quote = source.text()[0];
    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const kept = specifiers.filter((s) => s.field("name")?.text() !== "queryTypes");
    if (specifiers.length && !kept.length) {
      edits.push(remove(statement));
      continue;
    }
    for (const specifier of specifiers) {
      if (!kept.includes(specifier)) edits.push(...removeSpecifier(specifier));
    }
    edits.push(replace(source, `${quote}nuqs/server${quote}`));
  }
  return edits;
}

function removeSpecifier(specifier: SgNode): CommitChange[] {
  const siblings = namedChildren(specifier.parent());
  const index = siblings.findIndex((s) => s.equals(specifier));
  const next = siblings[index + 1];
  if (!next) return [remove(specifier)];
  // `a, b` → remove `a, ` by replacing it and the following separator.
  const edit = remove(specifier) as { startPos: number; endPos: number; insertedText: string };
  edit.endPos = next.range().start.index;
  return [edit];
}

function namedChildren(node: SgNode | null | undefined): SgNode[] {
  return (node?.children() ?? []).filter((child) => child.isNamed() && !child.is("comment"));
}

function unquote(text: string): string {
  return text.replace(/^['"`]|['"`]$/g, "");
}

function dedupe(edits: CommitChange[]): CommitChange[] {
  const seen = new Set<string>();
  return edits.filter((edit) => {
    const key = JSON.stringify(edit);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
