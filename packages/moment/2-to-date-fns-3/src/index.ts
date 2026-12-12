import type { Edit, SgNode } from "codemod/ast-grep";
import {
  callAt, configurationOf, findBindings, hasComment, inputOf, isName, key, literal, replaceBinding, usesOf, walk,
  type MomentCall,
} from "@codemod-models/moment-2";
import { dateFnsImports } from "@codemod-models/date-fns-3";

const PATTERNS = new Map([
  ["YYYY-MM-DD", "uuuu-MM-dd"], ["YYYY-MM-DD HH:mm:ss", "uuuu-MM-dd HH:mm:ss"],
  ["YYYY-MM", "uuuu-MM"], ["YYYY", "uuuu"], ["MM/DD/YYYY", "MM/dd/uuuu"],
  ["DD/MM/YYYY", "dd/MM/uuuu"], ["DD.MM.YYYY", "dd.MM.uuuu"],
  ["HH:mm", "HH:mm"], ["HH:mm:ss", "HH:mm:ss"], ["HH:mm:ss.SSS", "HH:mm:ss.SSS"],
]);

export function translatePattern(pattern: string): string | null {
  return PATTERNS.get(pattern) ?? null;
}

export interface Issue {
  line: number;
  column: number;
  reason: string;
}

const issue = (node: SgNode, reason: string): Issue => {
  const { line, column } = node.range().start;
  return { line: line + 1, column: column + 1, reason };
};

export interface Migration {
  changes: Edit[];
  migrated: number;
  flagged: Issue[];
}

function contains(outer: SgNode, inner: SgNode): boolean {
  const a = outer.range(), b = inner.range();
  return a.start.index <= b.start.index && a.end.index >= b.end.index;
}

/** A leading `(` can attach a formerly separate expression to the preceding statement. */
function needsStatementSeparator(node: SgNode): boolean {
  const start = node.range().start.index;
  for (let n: SgNode | null = node; n?.range().start.index === start; n = n.parent()) {
    if (n.kind() === "expression_statement") {
      return ["program", "statement_block", "switch_case", "switch_default"].includes(n.parent()?.kind() ?? "");
    }
  }
  return false;
}

/** Plans edits, without committing anything or changing package.json. */
export function migrateFile(root: SgNode, { configured = false }: { configured?: boolean } = {}): Migration {
  const nodes = walk(root);
  const bindings = findBindings(root, nodes);
  const result: Migration = { changes: [], migrated: 0, flagged: [] };
  if (!bindings.length) return result;
  function bail(reason: string): Migration {
    result.flagged = bindings.map((binding) => issue(binding.node, reason));
    return result;
  }

  if (configured || configurationOf(root, nodes, bindings).length) return bail("shared-configuration");
  if (bindings.length !== 1) return bail("multiple-module-accesses");
  const [binding] = bindings;
  if (binding.form === "other") return bail("unsupported-binding");
  if (hasComment(binding.node)) return bail("commented-binding");

  const names = nodes.filter(isName);
  if (nodes.some((n) => ["ERROR", "with_statement"].includes(n.kind()))
    || names.some((n) => n.text().includes("\\") || n.text() === "eval")) return bail("uncertain-syntax-or-scope");
  if (binding.form === "require" && names.some((n) => n.text() === "require"
    && (n.parent()?.kind() !== "call_expression" || key(n.parent()?.field("function") ?? root) !== key(n)))) {
    return bail("possible-require-shadow");
  }
  const refs = usesOf(binding, nodes);
  const calls = refs.map((ref) => callAt(binding, ref));
  if (calls.some((call) => !call)) return bail("possible-shadow-or-escape");
  const direct = calls as MomentCall[];
  if (direct.some((a) => direct.some((b) => a !== b
    && contains(a.members[0]?.node ?? a.factory, b.reference)))) return bail("nested-moment-calls");

  // Date is used either as a native constructor in the source or synthesized in the result.
  const nativeDate = names.every((n) => n.text() !== "Date" || (n.parent()?.kind() === "new_expression"
    && key(n.parent()?.field("constructor") ?? root) === key(n)));
  const source = root.text();
  const imports = dateFnsImports(source, {
    form: binding.form === "require" ? "cjs" : "esm",
    quote: binding.source.text()[0] === "'" ? "'" : '"',
  });
  for (const call of direct) {
    const first = call.members[0];
    const node = first?.node ?? call.factory;
    const flag = (reason: string) => result.flagged.push(issue(node, reason));
    if (call.modified || first?.modified) { flag("optional-or-typed-call"); continue; }
    if (hasComment(node)) { flag("commented-call"); continue; }
    if (!first) { flag("moment-value-escapes"); continue; }
    if (first.name !== "format" || !first.args) { flag("not-a-direct-format"); continue; }
    const pattern = first.args.length === 1 ? literal(first.args[0]) : null;
    const translated = pattern === null ? null : translatePattern(pattern);
    if (translated === null) { flag("unsupported-pattern"); continue; }
    const input = inputOf(call);
    if (input === "opaque") { flag("unsupported-input"); continue; }
    if (input !== "iso-day" && !nativeDate) { flag("possible-date-shadow"); continue; }
    const date = input === "iso-day" ? imports.invoke("parseISO", call.args[0].text())
      : input === "date-constructor" ? call.args[0].text()
        : `new Date(${call.args[0]?.text() ?? ""})`;
    const separator = needsStatementSeparator(node) ? ";" : "";
    result.changes.push(node.replace(`${separator}(${imports.formatOr(date, translated, "Invalid date")})`));
    result.migrated++;
  }
  if (result.migrated) {
    const statement = imports.statement();
    if (result.flagged.length) {
      // Keep the existing statement (including any trailing line comment) intact.
      const eol = source.includes("\r\n") ? "\r\n" : "\n";
      result.changes.push(replaceBinding(binding, statement + eol + binding.node.text()));
    } else {
      result.changes.push(replaceBinding(binding, statement));
    }
  } else if (!refs.length) {
    return bail("unused-binding");
  }
  return result;
}
