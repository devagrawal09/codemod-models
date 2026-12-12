// useHistory() and what code does with the history object it returns.

import { type SgNode } from "codemod/ast-grep";
import { apiOf, findImportsIn, usesOf, within, type Api } from "./apis.ts";
import { unwrap } from "./ast.ts";

/** One read of a `useHistory()` result. */
export interface HistoryUse {
  /** The identifier. */
  node: SgNode;
  /** `history.push(...)`: the property read (`push`); null when the object itself is used (passed on, returned, stored). */
  method: string | null;
  /** The call when the property is called directly: `history.push("/x")`. */
  callNode: SgNode | null;
  args: SgNode[];
  /** Optional chaining on the read or the call. */
  optional: boolean;
  /** Inside a function passed to a JSX event prop (`onClick={() => history.push("/x")}`), so it runs after render. */
  inEventHandler: boolean;
  /** Inside the function body the binding is declared in (closures included). */
  inScope: boolean;
}

/** One `useHistory()` call and the binding that keeps its result. */
export interface HistoryBinding {
  /** The `useHistory()` call. */
  callNode: SgNode;
  /** The callee: the imported `useHistory` (or its alias), or `RR.useHistory`. */
  calleeNode: SgNode;
  /** `history` in `const history = useHistory()`; null when the result isn't kept in a plain variable. */
  nameNode: SgNode | null;
  /** `const`, `let` or `var`; null without a declaration. */
  declaration: "const" | "let" | "var" | null;
  /** The variable has a type annotation. */
  typed: boolean;
  /** The statement block the declaration sits in, null when it isn't in one (module level, an arrow's expression body). */
  scopeNode: SgNode | null;
  uses: HistoryUse[];
}

/** The `useHistory()` calls in `node`'s subtree. */
export function findHistoryIn(node: SgNode): HistoryBinding[] {
  const out: HistoryBinding[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (apiOf(callee)?.name !== "useHistory") continue;
    const declarator = call.parent()?.kind() === "variable_declarator" && call.parent()!.field("value")?.equals(call) ? call.parent()! : null;
    const name = declarator?.field("name");
    const nameNode = name?.kind() === "identifier" ? name : null;
    const declarationNode = declarator?.parent();
    const keyword = declarationNode?.children().find((c) => ["const", "let", "var"].includes(String(c.kind())));
    const scopeNode = declarationNode?.parent()?.kind() === "statement_block" ? declarationNode.parent()! : null;
    out.push({
      callNode: call,
      calleeNode: callee!,
      nameNode,
      declaration: keyword ? (keyword.kind() as "const" | "let" | "var") : null,
      typed: !!declarator?.field("type"),
      scopeNode,
      uses: nameNode ? usesOf(nameNode).map((use) => readUse(use, scopeNode)) : [],
    });
  }
  return out;
}

function readUse(use: SgNode, scope: SgNode | null): HistoryUse {
  const member = use.parent();
  const isMember = member?.kind() === "member_expression" && member.field("object")?.equals(use);
  const method = isMember ? (member!.field("property")?.text() ?? null) : null;
  const invoked = isMember ? member!.parent() : null;
  const isCall = invoked?.kind() === "call_expression" && invoked.field("function")?.equals(member!);
  const optional = (isMember && member!.children().some((c) => c.kind() === "optional_chain")) || (!!isCall && invoked!.children().some((c) => c.kind() === "optional_chain"));
  return {
    node: use,
    method,
    callNode: isCall ? invoked! : null,
    args: isCall ? (invoked!.field("arguments")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? []) : [],
    optional,
    inEventHandler: inEventHandler(use, scope),
    inScope: !!scope && within(use, scope),
  };
}

/** Whether the innermost function around `node` (below `scope`) is the value of an `on*` JSX prop. */
function inEventHandler(node: SgNode, scope: SgNode | null): boolean {
  for (const a of node.ancestors()) {
    if (scope && a.equals(scope)) return false;
    if (a.kind() === "arrow_function" || a.kind() === "function_expression") {
      const holder = a.parent();
      const attr = holder?.kind() === "jsx_expression" ? holder.parent() : null;
      return attr?.kind() === "jsx_attribute" && /^on[A-Z]/.test(attr.child(0)?.text() ?? "");
    }
  }
  return false;
}

/** One reference to a React Router export. */
export interface ApiUse {
  /** The identifier, JSX tag name or member expression. */
  node: SgNode;
  api: Api;
}

/**
 * Every reference to a React Router export in `node`'s subtree, through its
 * import (aliases included), outside the import statements themselves.
 */
export function findApiUsesIn(node: SgNode): ApiUse[] {
  const locals = new Set(findImportsIn(node).map((i) => i.local));
  const out: ApiUse[] = [];
  if (!locals.size) return out;
  const ids = node.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "type_identifier" }] } });
  for (const id of ids) {
    if (!locals.has(id.text())) continue;
    if (id.ancestors().some((a) => a.kind() === "import_statement")) continue;
    const api = apiOf(id);
    if (api) out.push({ node: id, api });
  }
  return out;
}

/** The literal value of a `push`/`replace` argument, or null. */
export function literalArg(node: SgNode | undefined): string | null {
  const value = unwrap(node ?? null);
  if (value?.kind() !== "string") return null;
  return value.text().slice(1, -1);
}
