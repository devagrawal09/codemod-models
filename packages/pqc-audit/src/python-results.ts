import type { SgNode } from "codemod/ast-grep";
import { callGraph, dataflow, symbols, types } from "codemod/semantic";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { modeledFixedMethod, modeledMethod, modeledOperation, modeledReceiver, modeledResult, pythonCallArgs, type ExtractedCall } from "./python.ts";
import { isReceiverMethod } from "./receivers.ts";
import { pyDeclaredMethod } from "./receiver-scan.ts";

const children = (node: SgNode | null) => node?.children().filter((item) => item.isNamed() && item.kind() !== "comment") ?? [];
const key = (node: SgNode) => `${node.getRoot().filename()}:${node.range().start.index}:${node.range().end.index}`;
const identifier = /^[A-Za-z_]\w*$/;
type Origin = NonNullable<ExtractedCall["returned"]>;

/** One semantic pass per file. Never infer an owner from a callee or method name alone. */
export function applyPythonResults(calls: Map<ExtractedCall, SgNode>, libraries: readonly LibrarySecurity[]): void {
  const definitions = symbols("python").definition;
  const callees = callGraph("python").callees;
  const typeOf = types("python").typeOf;
  const { sources, calls: argumentsToParameters } = dataflow("python");
  const source = (node: SgNode) => {
    const edges = sources.get(node) ?? [];
    return edges.length === 1 && !edges[0]!.node.equals(node) ? edges[0]!.node : null;
  };
  const definition = (node: SgNode) => {
    const edges = definitions.get(node) ?? [];
    return edges.length === 1 ? edges[0]!.node : null;
  };
  const directTarget = (node: SgNode) => {
    const edges = callees.get(node) ?? [];
    const edge = edges.length === 1 ? edges[0] : undefined;
    if (edge?.node.kind() !== "function_definition") return null;
    if (edge.via === "direct" || (edge.via === "method" && edge.node.parent()?.kind() === "module")) return edge.node;
    return null;
  };
  const dominates = (start: SgNode, use: SgNode) => {
    const assign = start.parent();
    if (assign?.kind() !== "assignment") return true;
    if (assign.field("left")?.equals(use)) return true; // binding node to its own RHS
    const block = assign.parent()?.parent();
    return !!block && assign.range().end.index <= use.range().start.index &&
      use.ancestors().some((ancestor) => ancestor.equals(block));
  };

  const importedPath = (node: SgNode): string | null => {
    if (node.kind() === "attribute") {
      const object = node.field("object");
      const member = node.field("attribute")?.text();
      const path = object && importedPath(object);
      return path && member ? `${path}.${member}` : null;
    }
    if (node.kind() !== "identifier") return null;
    const def = definition(node);
    if (!def) return null;
    const alias = [def, ...def.ancestors()].find((n) => n.kind() === "aliased_import");
    const stmt = [def, ...def.ancestors()].find((n) => n.kind() === "import_statement" || n.kind() === "import_from_statement");
    if (stmt?.kind() === "import_statement") return alias?.field("name")?.text() ?? node.text();
    const module = stmt?.field("module_name")?.text();
    const name = alias?.field("name")?.text() ?? node.text();
    return module && !module.startsWith(".") ? `${module}.${name}` : null;
  };

  // Summarize only explicit, agreeing returns, and reject implicit None. A direct recursive
  // retry adds no distinct result, but cannot establish a result on its own.
  const summaries = new Map<string, Origin>();
  const noResult = new Set<string>();
  const active = new Set<string>();
  const origins = new Map<string, Origin>();
  const methods = new Map<string, boolean>();
  function callOrigin(node: SgNode, path: string): Origin {
    const args = node.field("arguments");
    return {
      path, args: args ? pythonCallArgs(args.text()) : [],
      file: node.getRoot().relativeFilename(), line: (args ?? node).range().start.line + 1,
    };
  }
  function summarize(fn: SgNode, fuel: number): Origin | null {
    if (fuel <= 0 || fn.text().startsWith("async ") || fn.parent()?.kind() === "decorated_definition" || fn.find({ rule: { kind: "yield" } })) return null;
    const id = key(fn);
    if (active.has(id)) return null;
    if (summaries.has(id)) return summaries.get(id) ?? null;
    active.add(id);
    try {
      const flow = exits(fn.field("body"), fuel);
      if (!flow || flow.falls) return null;
      let result: Origin | null = null;
      for (const node of flow.returns) {
        const expr = children(node)[0];
        if (!expr) return null;
        if (expr.kind() === "call" && expr.field("function")?.kind() === "identifier") {
          const target = directTarget(expr);
          if (target && key(target) === id) continue;
        }
        const value = origin(expr, fuel - 1);
        if (!value || (result && (result.path !== value.path || result.file !== value.file || result.line !== value.line || JSON.stringify(result.args) !== JSON.stringify(value.args)))) return null;
        result = value;
      }
      if (result) summaries.set(id, result);
      return result;
    } finally {
      active.delete(id);
    }
  }

  function origin(node: SgNode, fuel: number): Origin | null {
    if (fuel <= 0) return null;
    if (node.kind() === "parenthesized_expression") {
      const inner = children(node)[0];
      return inner ? origin(inner, fuel - 1) : null;
    }
    if (node.kind() === "identifier") {
      const value = source(node);
      return value && dominates(value, node) ? origin(value, fuel - 1) : null;
    }
    if (node.kind() !== "call") return null;
    const cached = origins.get(key(node));
    if (cached) return cached;
    const callee = node.field("function");
    if (!callee) return null;
    const target = directTarget(node);
    if (target) return summarize(target, fuel - 1);
    let path = importedPath(callee);
    if (!path && callee.kind() === "attribute") {
      const object = callee.field("object");
      const member = callee.field("attribute")?.text();
      if (object && member) path = modeledMethod(origin(object, fuel - 1)?.path ?? null, member, narrowed(object), libraries);
    }
    if (!path || !modeledResult(path, libraries) || !modeledOperation(path, libraries)) return null;
    return callOrigin(node, path);
  }

  function terminal(node: SgNode, fuel: number): boolean {
    if (fuel <= 0 || node.kind() !== "expression_statement") return false;
    const expr = children(node)[0];
    if (expr?.kind() !== "call") return false;
    const callee = expr.field("function");
    if (callee && importedPath(callee) === "sys.exit") return true;
    const object = callee?.field("object");
    if (object && callee?.field("attribute")?.text() === "exit" && typeOf.get(object) === "<module 'sys'>") return true;
    const target = directTarget(expr);
    if (!target || target.text().startsWith("async ") || target.parent()?.kind() === "decorated_definition") return false;
    const flow = exits(target.field("body"), fuel - 1);
    return !!flow && !flow.falls && !flow.returns.length;
  }

  function exits(block: SgNode | null, fuel: number): { returns: SgNode[]; falls: boolean } | null {
    if (!block || fuel <= 0) return null;
    const returns: SgNode[] = [];
    for (const stmt of children(block)) {
      if (stmt.kind() === "return_statement") return { returns: [...returns, stmt], falls: false };
      if (stmt.kind() === "raise_statement" || terminal(stmt, fuel - 1)) return { returns, falls: false };
      let branches: SgNode[] = [];
      let exhaustive = false;
      if (stmt.kind() === "if_statement") {
        const body = stmt.field("consequence");
        if (!body) return null;
        branches = [body];
        for (const clause of children(stmt).filter((child) => child.kind() === "elif_clause" || child.kind() === "else_clause")) {
          const branch = children(clause).find((child) => child.kind() === "block");
          if (!branch) return null;
          branches.push(branch);
          if (clause.kind() === "else_clause") exhaustive = true;
        }
      } else if (stmt.kind() === "try_statement") {
        // A finally block (or try/else) can change the return path; abstain.
        const parts = children(stmt);
        if (parts.some((child) => child.kind() !== "block" && child.kind() !== "except_clause")) return null;
        for (const part of parts) {
          const body = part.kind() === "block" ? part : children(part).find((child) => child.kind() === "block");
          if (!body) return null;
          branches.push(body);
        }
        exhaustive = true;
      } else if (stmt.kind() === "function_definition" || stmt.kind() === "class_definition") {
        continue; // these returns belong to another callable
      } else if (stmt.find({ rule: { kind: "return_statement" } })) {
        return null; // don't ignore a return from a control construct we don't summarize
      }
      for (const branch of branches) {
        const flow = exits(branch, fuel - 1);
        if (!flow) return null;
        returns.push(...flow.returns);
        if (flow.falls) exhaustive = false;
      }
      if (exhaustive) return { returns, falls: false };
    }
    return { returns, falls: true };
  }

  function narrowed(object: SgNode): string | undefined {
    if (object.kind() !== "identifier") return undefined;
    const def = definition(object);
    const reaching = source(object);
    if (!def || !reaching || !dominates(reaching, object)) return undefined;
    const same = (node: SgNode) => definition(node)?.equals(def) && source(node)?.equals(reaching);
    const guard = (stmt: SgNode, negative: boolean) => {
      let condition = stmt.field("condition");
      if (negative) {
        if (condition?.kind() !== "not_operator") return;
        condition = children(condition)[0] ?? null;
      }
      if (condition?.kind() !== "call") return;
      const test = condition.field("function");
      if (test?.kind() !== "identifier" || test.text() !== "isinstance" || definitions.get(test)?.length) return;
      const [value, type, ...extra] = children(condition.field("arguments"));
      if (!value || value.kind() !== "identifier" || value.text() !== object.text() || !same(value) || !type || extra.length) return;
      const path = importedPath(type);
      return path ? modeledReceiver(path, libraries) ?? undefined : undefined;
    };
    let at: SgNode = object;
    for (const parent of object.ancestors()) {
      if (parent.kind() === "function_definition" || parent.kind() === "lambda" || parent.kind() === "class_definition") break;
      if (parent.kind() === "block") {
        for (const prior of children(parent).reverse()) {
          if (prior.range().end.index > at.range().start.index || prior.kind() !== "if_statement") continue;
          const type = guard(prior, true);
          if (!type || children(prior).some((child) => child.kind() === "elif_clause" || child.kind() === "else_clause")) continue;
          const flow = exits(prior.field("consequence"), 8);
          if (flow && !flow.falls) return type;
        }
      } else if (parent.kind() === "if_statement" && parent.field("consequence")?.equals(at)) {
        const type = guard(parent, false);
        if (type) return type;
      }
      at = parent;
    }
    return undefined;
  }

  // Specialize a transparent receiver forwarder at each invocation. The receiver in the
  // body can be untyped, but the argument-to-parameter edge identifies this actual.
  // Only fixed methods are safe here: we don't substitute any arguments to the inner method.
  function forwardedReceiver(fn: SgNode, invocation: SgNode): Origin | null {
    if (fn.text().startsWith("async ") || fn.parent()?.kind() === "decorated_definition") return null;
    const [stmt, ...rest] = children(fn.field("body"));
    const inner = stmt?.kind() === "return_statement" ? children(stmt)[0] : null;
    if (rest.length || inner?.kind() !== "call") return null;
    const member = inner.field("function");
    const receiver = member?.field("object");
    const method = member?.field("attribute");
    if (receiver?.kind() !== "identifier" || !method) return null;
    const formal = source(receiver);
    const params = fn.field("parameters");
    if (!formal || !params || !formal.ancestors().some((node) => node.equals(params))) return null;
    const args = children(invocation.field("arguments"));
    if (args.some((arg) => arg.kind() === "list_splat" || arg.kind() === "dictionary_splat")) return null;
    const actuals = args.map((arg) => arg.kind() === "keyword_argument" ? arg.field("value") : arg)
      .filter((arg): arg is SgNode => !!arg && (argumentsToParameters.get(arg) ?? []).some((edge) => edge.node.equals(formal)));
    if (actuals.length !== 1) return null;
    const maker = origin(actuals[0]!, 18);
    const path = maker && modeledFixedMethod(maker.path, method.text(), libraries);
    return path ? { ...callOrigin(inner, path), via: "forwarded-receiver" } : null;
  }

  for (const [call, node] of calls) {
    const callee = node.field("function");
    if (!callee) continue;
    const alreadyModeled = !!call.fullPath && modeledOperation(call.fullPath, libraries);
    if (!alreadyModeled && (callee.kind() === "identifier" || callee.kind() === "attribute")) {
      const target = directTarget(node);
      if (target && !target.ancestors().some((ancestor) => ancestor.kind() === "class_definition") &&
          !node.ancestors().some((ancestor) => ancestor.equals(target))) {
        const id = key(target);
        if (!noResult.has(id)) {
          const result = summarize(target, 18);
          if (result) {
            call.returned = result;
            origins.set(key(node), result);
          } else noResult.add(id);
        }
        if (!call.returned) {
          const forwarded = forwardedReceiver(target, node);
          if (forwarded) call.returned = forwarded;
        }
        continue;
      }
    }
    if (callee.kind() === "attribute") {
      const object = callee.field("object");
      const name = callee.field("attribute")?.text();
      if (!object || !name || !identifier.test(name)) continue;
      if (!methods.has(name)) methods.set(name, isReceiverMethod(name, libraries));
      if (!methods.get(name)) continue;
      call.receiverType = narrowed(object);
      if (!alreadyModeled) {
        const result = origin(object, 18);
        call.receiverOrigin = result?.path ?? null;
        const path = modeledMethod(result?.path ?? null, name, call.receiverType, libraries);
        const typed = path ? null : pyDeclaredMethod(object, name, libraries);
        if (path) {
          call.fullPath = path;
          call.via = call.receiverType ? "guarded-type" : "modeled-result";
          if (modeledResult(path, libraries)) origins.set(key(node), callOrigin(node, path));
        } else if (typed && modeledResult(typed, libraries)) {
          call.fullPath = typed;
          call.via = "declared-type";
          origins.set(key(node), callOrigin(node, typed));
        }
      }
    }
  }
}
