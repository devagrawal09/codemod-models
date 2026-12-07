import type { SgNode } from "codemod/ast-grep";

const named = (node: SgNode | null | undefined) => node?.children().filter((part) => part.isNamed() && part.kind() !== "comment") ?? [];
const unwrap = (node: SgNode | null | undefined): SgNode | null => {
  while (node?.kind() === "parenthesized_expression") node = named(node)[0];
  return node ?? null;
};
const invocation = (node: SgNode | null | undefined) => {
  const expr = unwrap(node);
  return expr?.kind() === "await_expression" ? unwrap(named(expr)[0]) : null;
};
const negated = (node: SgNode | null | undefined): SgNode | null => {
  const expr = unwrap(node);
  return expr?.kind() === "unary_expression" && expr.field("operator")?.text() === "!" ? unwrap(expr.field("argument")) : null;
};
const alternative = (node: SgNode) => {
  const other = node.field("alternative");
  return other?.kind() === "else_clause" ? named(other)[0] : other;
};

// Possible outcomes of *unverified* paths. Once verification succeeds a path
// can be dropped. Implicit exceptions still matter before success, since a
// handler could return early and otherwise make the proof unsound.
const next = 1, raises = 2, returns = 4, breaks = 8, unsupported = 16;

type Expression = (expr: SgNode | null) => number;
function paths(body: SgNode | null | undefined, expression: Expression, guard: (condition: SgNode | null) => boolean,
  retry: (value: SgNode | null) => boolean = () => false): number {
  let visited = 0;
  const step = (stmt: SgNode | null | undefined, depth: number): number => {
    if (!stmt) return next;
    if (++visited > 512 || depth > 24) return unsupported;
    const walk = (node: SgNode | null | undefined) => step(node, depth + 1);
    switch (stmt.kind()) {
      case "statement_block": {
        let state = next;
        for (const child of named(stmt)) {
          if (!(state & next)) break;
          state = (state & ~next) | walk(child);
        }
        return state;
      }
      case "if_statement": {
        const condition = unwrap(stmt.field("condition"));
        if (guard(condition)) return raises | walk(stmt.field("consequence"));
        return raises | walk(stmt.field("consequence")) | walk(alternative(stmt));
      }
      case "try_statement": {
        if (stmt.field("finalizer")) return unsupported;
        const body = walk(stmt.field("body"));
        const handler = stmt.field("handler");
        return handler && body & raises ? (body & ~raises) | walk(handler.field("body")) : body;
      }
      case "for_in_statement": {
        // A for-of may do zero iterations or fail before/during iteration.
        // On an unverified path the only state we retain is unchanged.
        if (!stmt.children().some((part) => part.kind() === "of") || stmt.field("left")?.kind() !== "identifier") return unsupported;
        return next | raises | (walk(stmt.field("body")) & ~breaks);
      }
      case "break_statement": return named(stmt).length ? unsupported : breaks;
      case "continue_statement": return named(stmt).length ? unsupported : breaks;
      case "throw_statement": return raises;
      case "return_statement": {
        const value = unwrap(named(stmt)[0]);
        return value && retry(value) ? raises : expression(value) & next ? returns | raises : raises;
      }
      case "lexical_declaration":
      case "variable_declaration":
        return named(stmt).some((part) => !(expression(unwrap(part.field("value"))) & next)) ? raises : next | raises;
      case "expression_statement": return expression(unwrap(named(stmt)[0]));
      case "function_declaration":
      case "empty_statement": return next;
      default: return unsupported;
    }
  };
  return step(body, 0);
}

const throwsOnAllPaths = (body: SgNode | null | undefined) => paths(body, () => next | raises, () => false) === raises;

/**
 * A single bounded control proof, starting with no successful verification.
 * We also accept a retry loop with an uninitialized result: on unverified
 * paths the result is still undefined, and a `!result` guard must stop them.
 * An exact tail self-call can prove the invariant inductively: any finite
 * successful return still passes through a successful verify.
 */
export function failClosed(fn: SgNode, call: SgNode, contract: "rejects" | "false",
  isSelfCall: (value: SgNode) => boolean): boolean {
  const body = fn.field("body");
  if (body?.kind() !== "statement_block" || !fn.children().some((part) => part.kind() === "async") ||
      fn.children().some((part) => part.kind() === "*")) return false;
  if (call.field("optional_chain") || call.field("function")?.field("optional_chain")) return false;
  const selected = (expr: SgNode | null) => Boolean((invocation(expr) ?? (contract === "false" ? expr : null))?.equals(call));

  const awaitNode = call.ancestors().find((part) => invocation(part)?.equals(call));
  const assignment = awaitNode?.ancestors().find((part) => part.kind() === "assignment_expression" && selected(unwrap(part.field("right"))));
  const lhs = assignment?.field("left");
  const name = lhs?.kind() === "identifier" ? lhs.text() : null;
  const ids = name ? body.findAll({ rule: { any: [{ kind: "identifier" }, { kind: "shorthand_property_identifier_pattern" }] } })
    .filter((id) => id.text() === name) : [];
  const declaration = ids.find((id) => {
    const decl = id.parent(), statement = decl?.parent();
    return decl?.kind() === "variable_declarator" && decl.field("name")?.equals(id) && !decl.field("value") &&
      statement?.kind() === "lexical_declaration" && /^let\b/.test(statement.text()) && statement.parent()?.equals(body);
  });
  const sentinel = contract === "rejects" && declaration && ids.every((id) =>
    id.equals(declaration) || id.equals(lhs!) || id.ancestors().some((part) => negated(part)?.equals(id))) ? name : null;
  // Direct eval could change the uninitialized binding without a syntax write.
  if (sentinel && body.find({ rule: { kind: "identifier", regex: "^eval$" } })) return false;

  const expression: Expression = (expr) =>
    contract === "rejects" && (selected(expr) || (sentinel && expr?.equals(assignment!))) ? raises : next | raises;
  const guard = (condition: SgNode | null) => {
    const argument = negated(condition);
    return !!argument && (contract === "false" ? selected(argument) : !!sentinel && argument.kind() === "identifier" && argument.text() === sentinel);
  };
  // Avoid vacuously proving a totally unrelated call in a function that only throws.
  let sawVerify = false;
  const result = paths(body, (expr) => {
    const state = expression(expr);
    if (state === raises) sawVerify = true;
    return state;
  }, (condition) => {
    const matched = guard(condition);
    if (matched && contract === "false") sawVerify = true;
    return matched;
  }, (value) => !!value && isSelfCall(invocation(value) ?? value));
  return sawVerify && result === raises;
}

/** The imported wrapper's rejection cannot be swallowed on the invocation's own path. */
export function propagatesAwait(call: SgNode): boolean {
  if (call.field("optional_chain") || call.field("function")?.field("optional_chain")) return false;
  const enclosing = call.ancestors();
  const awaited = enclosing.find((part) => part.kind() === "await_expression" && invocation(part)?.equals(call));
  if (!awaited) return false;
  for (const part of awaited.ancestors()) {
    if (["function_declaration", "function_expression", "function", "arrow_function", "method_definition"].includes(String(part.kind()))) break;
    if (part.kind() !== "try_statement") continue;
    if (part.field("finalizer")) return false;
    const body = part.field("body");
    if (part.field("handler") && body && enclosing.some((ancestor) => ancestor.equals(body)) &&
        !throwsOnAllPaths(part.field("handler")?.field("body"))) return false;
  }
  return true;
}
