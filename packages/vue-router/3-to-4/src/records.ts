// Route records: catch-all `*` paths, unnamed params, `caseSensitive`,
// `pathToRegexpOptions`, and the redirects Vue Router 4 resolves differently.

import type { SgNode } from "codemod/ast-grep";
import { replace } from "codemod/ast-edit";

import { emptyPlan, entriesOf, entryHolding, keyName, manual, models, quoted, strip, type Plan } from "./shared.ts";

/**
 * A Vue Router 3 path in Vue Router 4's syntax: a `*` segment becomes
 * `:pathMatch(.*)*`, a `*` inside a segment `:pathMatch(.*)`, an unnamed
 * group `(...)` gets the name `pathMatch` (Vue Router 3 named unnamed params
 * `pathMatch` too). Null when the path has more than one of them.
 */
export function migratePath(path: string, isChild: boolean): string | null {
  let out = "";
  let count = 0;
  let depth = 0;
  for (let i = 0; i < path.length; i++) {
    const c = path[i];
    if (c === "\\") {
      out += c + (path[i + 1] ?? "");
      i++;
      continue;
    }
    if (c === "(") {
      if (depth === 0 && !/:[A-Za-z_$][\w$]*$/.test(path.slice(0, i))) {
        count++;
        out += ":pathMatch";
      }
      depth++;
      out += c;
      continue;
    }
    if (c === ")") {
      depth--;
      out += c;
      continue;
    }
    // `*` after a param or a group is a repeat modifier (`:path*`), which Vue Router 4 keeps.
    if (c === "*" && depth === 0 && !/[\w$)]$/.test(path.slice(0, i))) {
      count++;
      const segment = (i === 0 || path[i - 1] === "/") && (i === path.length - 1 || path[i + 1] === "/");
      out += segment ? ":pathMatch(.*)*" : ":pathMatch(.*)";
      continue;
    }
    out += c;
  }
  if (count > 1) return null;
  if (!isChild && !out.startsWith("/") && path === "*") out = `/${out}`;
  return out;
}

/** Whether a path needs `migratePath`. */
function needsMigration(path: string): boolean {
  return migratePath(path, true) !== path;
}

const PATH_OPTIONS = ["sensitive", "strict", "end"];

export function recordsPlan(root: SgNode): Plan {
  const { v3 } = models();
  const plan = emptyPlan();
  for (const record of v3.findRouteRecords(root)) {
    const isChild = record.source === "children";
    if (record.path !== null && record.pathNode && needsMigration(record.path)) {
      const next = migratePath(record.path, isChild);
      if (next === null) {
        plan.manual.push(manual(record.pathNode, record.file, record.line, `path: "${record.path}"`, "more than one wildcard or unnamed param; Vue Router 4 needs each named, like /:pathMatch(.*)*"));
      } else {
        plan.edits.push({ node: record.pathNode, edit: replace(record.pathNode, quoted(record.pathNode, next)) });
      }
    }
    if (record.caseSensitiveNode) {
      const entry = entryHolding(record.caseSensitiveNode);
      if (entry?.is("pair")) plan.edits.push({ node: entry, edit: replace(entry.field("key")!, "sensitive") });
    }
    if (record.pathToRegexpOptionsNode) {
      const entry = entryHolding(record.pathToRegexpOptionsNode);
      const options = strip(record.pathToRegexpOptionsNode);
      const inner = entriesOf(options);
      const keys = inner.map((e) => keyName(e) ?? "");
      const clash = keys.some((k) => record.keys.includes(k));
      if (entry && options?.is("object") && keys.every((k) => PATH_OPTIONS.includes(k)) && !clash) {
        plan.edits.push({ node: entry, edit: replace(entry, inner.map((e) => e.text()).join(", ")) });
      } else {
        plan.manual.push(manual(record.pathToRegexpOptionsNode, record.file, record.line, "pathToRegexpOptions", "Vue Router 4 takes only sensitive, strict and end, on the record itself; move them there"));
      }
    }
    if (record.redirect !== null && record.redirect.includes(":")) {
      plan.manual.push(manual(record.redirectNode!, record.file, record.line, `redirect: "${record.redirect}"`, "Vue Router 4 doesn't fill a redirect path's params from the current route; redirect to a name, or use (to) => ({ path: ..., params: to.params })"));
    }
    if (isChild && record.path === "" && record.redirect !== null && !record.redirect.startsWith("/")) {
      plan.manual.push(manual(record.redirectNode!, record.file, record.line, `redirect: "${record.redirect}"`, "a relative redirect in an empty-path child resolves from the parent's path without a trailing slash in Vue Router 4; give the full path (or give the parent path a trailing slash)"));
    }
  }
  return plan;
}
