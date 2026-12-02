import { remove, replace } from "codemod/ast-edit";
import type { SgNode } from "codemod/ast-grep";
import type { CommitChange } from "codemod/workflow";
import { insertAt } from "./edit.ts";
import { unquote } from "./syntax.ts";

/**
 * Exports that moved to their own package during 1.x. `since` is the first
 * 1.x minor whose own package exists, so moving is safe from that minor on.
 */
export const MOVED_EXPORTS: readonly { name: string; from: readonly string[]; to: string; package: string; since: readonly [number, number] }[] = [
  { name: "passkey", from: ["better-auth/plugins/passkey"], to: "@better-auth/passkey", package: "@better-auth/passkey", since: [1, 4] },
  { name: "passkeyClient", from: ["better-auth/client/plugins"], to: "@better-auth/passkey/client", package: "@better-auth/passkey", since: [1, 4] },
  { name: "sso", from: ["better-auth/plugins/sso"], to: "@better-auth/sso", package: "@better-auth/sso", since: [1, 4] },
  { name: "ssoClient", from: ["better-auth/client/plugins"], to: "@better-auth/sso/client", package: "@better-auth/sso", since: [1, 4] },
  { name: "apiKey", from: ["better-auth/plugins"], to: "@better-auth/api-key", package: "@better-auth/api-key", since: [1, 5] },
  { name: "apiKeyClient", from: ["better-auth/client/plugins"], to: "@better-auth/api-key/client", package: "@better-auth/api-key", since: [1, 5] },
];

/** Endpoints renamed during 1.x (old name → new name), on the server API and the client alike. */
export const RENAMED_ENDPOINTS: Readonly<Record<string, string>> = {
  forgetPassword: "requestPasswordReset",
};

export interface MovedImport {
  /** The import specifier. */
  node: SgNode;
  statementNode: SgNode;
  name: string;
  from: string;
  to: string;
  /** The package to declare (`@better-auth/passkey`). */
  package: string;
  /** The minor it moved in (`1.4`). */
  since: string;
}

/** Imports inside `node` of exports that moved to their own package by `version` (`[1, 7]`). */
export function findMovedImports(node: SgNode, version: readonly [number, number]): MovedImport[] {
  const out: MovedImport[] = [];
  const root = node.getRoot().root();
  for (const statement of root.findAll({ rule: { kind: "import_statement" } })) {
    const source = statement.field("source");
    if (!source) continue;
    const from = unquote(source.text());
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")?.text();
      const move = MOVED_EXPORTS.find((m) => m.name === name && m.from.includes(from));
      if (!move || version[0] !== move.since[0] || version[1] < move.since[1]) continue;
      const r = spec.range();
      const n = node.range();
      if (r.start.index < n.start.index || r.end.index > n.end.index) continue;
      out.push({ node: spec, statementNode: statement, name: move.name, from, to: move.to, package: move.package, since: move.since.join(".") });
    }
  }
  return out;
}

/**
 * Moves imports to their new modules, keeping aliases and `type`: a
 * statement whose every name moves to one module just gets the new module;
 * otherwise the names leave it and new statements follow it.
 */
export function moveImports(moves: readonly MovedImport[]): CommitChange[] {
  const byStatement = new Map<number, MovedImport[]>();
  for (const m of moves) {
    const key = m.statementNode.range().start.index;
    byStatement.set(key, [...(byStatement.get(key) ?? []), m]);
  }
  const changes: CommitChange[] = [];
  for (const group of byStatement.values()) {
    const statement = group[0]!.statementNode;
    const source = statement.field("source")!;
    const quote = source.text()[0];
    const specifiers = statement.findAll({ rule: { kind: "import_specifier" } });
    const hasDefault = statement.find({ rule: { kind: "import_clause" } })?.children().some((c) => c.kind() === "identifier");
    const typeOnly = /^import\s+type\s/.test(statement.text());
    const targets = new Set(group.map((m) => m.to));
    if (group.length === specifiers.length && !hasDefault && targets.size === 1) {
      changes.push(replace(source, `${quote}${group[0]!.to}${quote}`));
      continue;
    }
    const lines = [...targets].map((to) => {
      const names = group.filter((m) => m.to === to).map((m) => m.node.text()).join(", ");
      return `import ${typeOnly ? "type " : ""}{ ${names} } from ${quote}${to}${quote};`;
    });
    if (group.length === specifiers.length && !hasDefault) {
      changes.push(replace(statement, lines.join("\n")));
      continue;
    }
    for (const m of group) changes.push(remove(m.node));
    changes.push(insertAt(statement, statement.range().end.index, `\n${lines.join("\n")}`));
  }
  return changes;
}
