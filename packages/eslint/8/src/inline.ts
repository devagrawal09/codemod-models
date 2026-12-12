// Inline configuration comments in source files: /* eslint ... */, /* eslint-env */, /* global */, disable directives.

import type { SgNode } from "codemod/ast-grep";

export type InlineKind = "eslint" | "eslint-env" | "global" | "exported" | "eslint-disable" | "eslint-enable" | "eslint-disable-line" | "eslint-disable-next-line";

export interface InlineComment {
  node: SgNode;
  kind: InlineKind;
  /** What follows the directive, without its `-- description`. */
  value: string;
  /** The names it lists: environments (`eslint-env`), globals (`global`, with `:writable` cut), rules (disable directives); rule ids for `eslint`. */
  names: string[];
  description: string | null;
}

const DIRECTIVE = /^(eslint-disable-next-line|eslint-disable-line|eslint-disable|eslint-enable|eslint-env|eslint|globals?|exported)(?:\s([\s\S]*))?$/;

function ruleIds(value: string): string[] {
  // `semi: 2, quotes: [2, "double"]`: the ids are the keys at depth 0.
  const out: string[] = [];
  let depth = 0;
  let start = 0;
  const take = (part: string) => {
    const m = /^\s*["']?([@\w\-/]+)["']?\s*:/.exec(part);
    if (m) out.push(m[1]);
  };
  for (let i = 0; i < value.length; i++) {
    const c = value[i];
    if (c === "[" || c === "{") depth++;
    else if (c === "]" || c === "}") depth--;
    else if (c === "," && depth === 0) {
      take(value.slice(start, i));
      start = i + 1;
    }
  }
  take(value.slice(start));
  return out;
}

/** The inline config comments in `node`'s subtree, in source order. Line comments count only for `-line` and `-next-line` directives, as in ESLint 8. */
export function findInlineComments(node: SgNode): InlineComment[] {
  const out: InlineComment[] = [];
  for (const c of node.findAll({ rule: { kind: "comment" } })) {
    const text = c.text();
    const block = text.startsWith("/*");
    const body = (block ? text.slice(2, -2) : text.slice(2)).trim();
    const m = DIRECTIVE.exec(body);
    if (!m) continue;
    const kind = (m[1] === "globals" ? "global" : m[1]) as InlineKind;
    if (!block && kind !== "eslint-disable-line" && kind !== "eslint-disable-next-line") continue;
    const [raw, ...desc] = (m[2] ?? "").split(/\s-{2,}\s/);
    const value = raw.trim();
    const names =
      kind === "eslint"
        ? ruleIds(value)
        : value
            .split(/[\s,]+/)
            .filter(Boolean)
            .map((n) => (kind === "global" ? n.split(":")[0] : n));
    out.push({ node: c, kind, value, names, description: desc.length ? desc.join(" -- ").trim() : null });
  }
  return out;
}
