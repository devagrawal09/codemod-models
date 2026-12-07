import type { SgNode } from "codemod/ast-grep";
import { callGraph, dataflow, symbols, types } from "codemod/semantic";
import type { LibrarySecurity } from "@codemod-models/security-facts-1";
import { modeledArgumentDependent, modeledControls, modeledMethod, modeledOperation, modeledPropertyWrite, modeledReceiver, modeledResult, pythonCallArgs, type ExtractedCall, type PyUse } from "./python.ts";
import { buildDeclaredUse, isReceiverMethod } from "./receivers.ts";
import { pyDeclaredMethod } from "./receiver-scan.ts";

const children = (node: SgNode | null) => node?.children().filter((item) => item.isNamed() && item.kind() !== "comment") ?? [];
const key = (node: SgNode) => `${node.getRoot().filename()}:${node.range().start.index}:${node.range().end.index}`;
const identifier = /^[A-Za-z_]\w*$/;
type Origin = NonNullable<ExtractedCall["returned"]>;

// These setters return a new builder of the same nominal type, not a crypto operation.
// Keep this restricted to exact, modeled constructors; arbitrary fluent calls can change type.
const fluentBuilders: ReadonlyMap<string, ReadonlySet<string>> = new Map([
  ["cryptography.x509.CertificateBuilder", new Set([
    "subject_name", "issuer_name", "public_key", "serial_number", "not_valid_before", "not_valid_after", "add_extension",
  ])],
  ["cryptography.x509.CertificateSigningRequestBuilder", new Set(["subject_name", "add_extension", "add_attribute"])],
]);

/** Confirm that the lexical import actually binds this callee, not a local namesake. */
export function importedFrom(call: SgNode, line: number | null): boolean {
  let part = call.field("function");
  while (part?.kind() === "attribute") part = part.field("object");
  if (part?.kind() !== "identifier" || line === null) return false;
  try {
    const definitions = symbols("python").definition.get(part) ?? [];
    return definitions.length === 1 && [definitions[0]!.node, ...definitions[0]!.node.ancestors()].some((ancestor) =>
      ["import_statement", "import_from_statement"].includes(String(ancestor.kind())) &&
      ancestor.getRoot().relativeFilename() === call.getRoot().relativeFilename() && ancestor.range().start.line + 1 === line);
  } catch {
    return false;
  }
}

/** One semantic pass per file. Never infer an owner from a callee or method name alone. */
export function applyPythonResults(root: SgNode, calls: Map<ExtractedCall, SgNode>, libraries: readonly LibrarySecurity[]): Map<PyUse, SgNode> {
  const definitions = symbols("python").definition;
  const { callees, callers } = callGraph("python");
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
  const importStatement = (node: SgNode) => [node, ...node.ancestors()].find((n) =>
    n.kind() === "import_statement" || n.kind() === "import_from_statement");

  const importedPath = (node: SgNode): string | null => {
    if (node.kind() === "attribute") {
      const object = node.field("object");
      const member = node.field("attribute")?.text();
      const path = object && importedPath(object);
      return path && member ? `${path}.${member}` : null;
    }
    if (node.kind() !== "identifier") return null;
    const edges = sources.get(node) ?? [];
    const declared = definitions.get(node) ?? [];
    // Older Python analysis can keep the import as the source of a rebound module name.
    // Don't treat that edge as proof when symbols resolves this use to a preceding local.
    if (declared.some((edge) => edge.node.range().start.index <= node.range().start.index && !importStatement(edge.node))) return null;
    // External imports need not have a workspace definition. Their reaching import binding
    // still provides the path, whereas a reassignment or parameter does not.
    const def = edges.length === 0 ? definition(node) :
      edges.length === 1 && edges[0]!.kind === "import" ? edges[0]!.node : null;
    if (!def) return null;
    const alias = [def, ...def.ancestors()].find((n) => n.kind() === "aliased_import");
    const stmt = importStatement(def);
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
      if (object && member) {
        const maker = origin(object, fuel - 1);
        if (maker && fluentBuilders.get(maker.path)?.has(member)) return maker;
        path = modeledMethod(maker?.path ?? null, member, narrowed(object), libraries, maker?.args);
      }
    }
    if (!path) return null;
    const made = callOrigin(node, path);
    return modeledResult(path, libraries, made.args) ? made : null;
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

  interface Frame {
    fn: SgNode;
    params: SgNode;
    actuals: SgNode[];
    parent: Frame | null;
  }
  const splat = (arg: SgNode) => arg.kind() === "list_splat" || arg.kind() === "dictionary_splat";

  function actualFor(formal: SgNode, frame: Frame): SgNode | null {
    const matches = frame.actuals.filter((arg) => {
      const value = arg.kind() === "keyword_argument" ? arg.field("value") : arg;
      return value && (argumentsToParameters.get(value) ?? []).some((edge) => edge.node.equals(formal));
    });
    if (matches.length !== 1) return null;
    const arg = matches[0]!;
    return arg.kind() === "keyword_argument" ? arg.field("value") : arg;
  }

  // Walk backwards only through simple reaching definitions and the exact invocation stack.
  // Never use callers of a formal as a global pool of possible key makers.
  function valueAt(node: SgNode, frame: Frame | null, fuel: number, forwarded = false):
      { node: SgNode; frame: Frame | null; forwarded: boolean } | null {
    if (fuel <= 0) return null;
    if (node.kind() === "parenthesized_expression") {
      const value = children(node)[0];
      return value ? valueAt(value, frame, fuel - 1, forwarded) : null;
    }
    if (node.kind() !== "identifier") return { node, frame, forwarded };
    if (frame && node.ancestors().some((ancestor) => ancestor.equals(frame.params))) {
      // A reassigned parameter can still be named as the source of a later read.
      if (sources.get(node)?.length) return null;
      const actual = actualFor(node, frame);
      return actual ? valueAt(actual, frame.parent, fuel - 1, true) : null;
    }
    const edges = sources.get(node) ?? [];
    if (!edges.length) return { node, frame, forwarded };
    const value = source(node);
    if (!value || !dominates(value, node)) return null;
    if (edges[0]!.kind === "parameter" && !frame) {
      return sources.get(value)?.length ? null : { node, frame, forwarded };
    }
    return valueAt(value, frame, fuel - 1, forwarded);
  }

  /** Specialize a returned receiver method only when every normal return proves the same use. */
  function forwardedReceiver(fn: SgNode, invocation: SgNode, parent: Frame | null, fuel: number, budget: { left: number }): Origin | null {
    if (--budget.left < 0 || fuel <= 0 || fn.text().startsWith("async ") || fn.parent()?.kind() === "decorated_definition" ||
        fn.ancestors().some((node) => node.kind() === "class_definition") || fn.find({ rule: { kind: "yield" } })) return null;
    for (let frame = parent; frame; frame = frame.parent) if (frame.fn.equals(fn)) return null;
    if (!(callers.get(fn) ?? []).some((edge) => edge.site?.equals(invocation))) return null;
    const params = fn.field("parameters");
    const actuals = children(invocation.field("arguments"));
    if (!params || actuals.some(splat)) return null;
    const frame = { fn, params, actuals, parent };

    function returned(expr: SgNode): Origin | null {
      if (--budget.left < 0) return null;
      const inner = valueAt(expr, frame, 24)?.node;
      if (!inner || !inner.ancestors().some((node) => node.equals(fn))) return null;
      if (inner.kind() === "conditional_expression") {
        const [yes, , no] = children(inner);
        return yes && no ? agreed([returned(yes), returned(no)]) : null;
      }
      if (inner.kind() !== "call") return null;
      const target = directTarget(inner);
      if (target) return forwardedReceiver(target, inner, frame, fuel - 1, budget);
      if (callees.get(inner)?.length) return null; // Resolved local dispatch, not a modeled library method.
      const member = inner.field("function");
      const receiver = member?.field("object");
      const method = member?.field("attribute")?.text();
      if (!receiver || !method) return null;
      const actual = valueAt(receiver, frame, 24);
      if (!actual?.forwarded || actual.frame) return null;
      const maker = origin(actual.node, 18);
      const path = maker ? modeledMethod(maker.path, method, undefined, libraries, maker.args) : pyDeclaredMethod(actual.node, method, libraries);
      if (!path) return null;
      const args = children(inner.field("arguments"));
      if (args.some(splat)) return null;
      // Substitute only literal values reached by exact edges. Keep unknown slots present so a
      // supplied but unresolved algorithm is not confused with the library's omitted default.
      const slots = args.map((arg) => {
        const keyword = arg.kind() === "keyword_argument" ? arg.field("name") : null;
        const value = valueAt(keyword ? arg.field("value")! : arg, frame, 24)?.node;
        const text = value && ["string", "integer", "none", "list", "dictionary"].includes(String(value.kind())) &&
          !value.find({ rule: { any: [{ kind: "identifier" }, { kind: "interpolation" }, { kind: "dictionary_splat" }, { kind: "list_splat" }] } })
          ? value.text() : "...";
        return keyword ? `${keyword.text()}=${text}` : text;
      });
      return { ...callOrigin(inner, path), args: pythonCallArgs(`(${slots.join(", ")})`), via: "forwarded-receiver", ...(maker ? { maker } : {}) };
    }

    function agreed(results: (Origin | null)[]): Origin | null {
      const first = results[0];
      if (!first) return null;
      const controls = JSON.stringify(modeledControls(first, libraries));
      const maker = JSON.stringify(first.maker);
      if (!results.every((result) => result?.path === first.path &&
        JSON.stringify(result.maker) === maker &&
        JSON.stringify(modeledControls(result, libraries)) === controls)) return null;
      return first;
    }
    const flow = exits(fn.field("body"), fuel);
    if (!flow || flow.falls) return null;
    return agreed(flow.returns.map((stmt) => {
      const expr = children(stmt)[0];
      return expr ? returned(expr) : null;
    }));
  }

  function controlValue(node: SgNode, names: Record<string, string>, flags: boolean, fuel: number): string[] | null {
    if (fuel <= 0) return null;
    const path = importedPath(node);
    if (path) return Object.hasOwn(names, path) ? [names[path]!] : null;
    const value = valueAt(node, null, 16)?.node;
    if (!value) return null;
    if (!value.equals(node)) return controlValue(value, names, flags, fuel - 1);
    if (!flags || value.kind() !== "binary_operator" || value.field("operator")?.text() !== "|") return null;
    const left = value.field("left");
    const right = value.field("right");
    const a = left && controlValue(left, names, flags, fuel - 1);
    const b = right && controlValue(right, names, flags, fuel - 1);
    return a && b ? [...new Set([...a, ...b])] : null;
  }

  function propertyWrites(): Map<PyUse, SgNode> {
    const sites = new Map<PyUse, SgNode>();
    const names = new Set(libraries.flatMap((lib) => (lib.crypto ?? [])
      .filter((op) => op.access === "property-write").map((op) => op.api.split(".").at(-1))));
    if (!names.size) return sites;
    for (const node of root.findAll({ rule: { any: [{ kind: "assignment" }, { kind: "augmented_assignment" }] } })) {
      const target = node.field("left");
      if (target?.kind() !== "attribute") continue;
      const member = target.field("attribute")?.text();
      const object = target.field("object");
      let value = node.field("right");
      while (value?.kind() === "assignment") value = value.field("right"); // chained assignments
      if (!member || !names.has(member) || !object || !value) continue;
      const maker = origin(object, 18);
      const hit = maker && modeledPropertyWrite(maker.path, member, libraries);
      if (!maker || !hit) continue;
      const operator = node.kind() === "assignment" ? "=" : node.field("operator")?.text();
      const control = hit.op.writeValue;
      const flags = control?.kind === "flags";
      let action = "sets";
      if (flags && operator === "&=") {
        const mask = valueAt(value, null, 16)?.node;
        if (mask?.kind() !== "unary_operator" || mask.field("operator")?.text() !== "~") continue;
        value = mask.field("argument");
        if (!value) continue;
        action = "clears flags on";
      } else if (flags && operator === "|=") action = "sets flags on";
      else if (operator !== "=") continue;
      else if (flags) action = "replaces";
      const labels = control && controlValue(value, control.names, flags, 12);
      if (flags && !labels) continue; // e.g. OP_NO_COMPRESSION is not a protocol-version control.
      const fn = node.ancestors().find((parent) => parent.kind() === "function_definition");
      const line = target.range().start.line + 1;
      const use = buildDeclaredUse(root.getRoot().relativeFilename(), line, member, hit, fn?.field("name")?.text() ?? null, line);
      const setting = labels ? labels.join(" | ") : "a value not resolved here";
      sites.set({
        ...use,
        resolution: { ...use.resolution, via: "modeled-property-write", definedAt: { file: maker.file, line: maker.line } },
        algorithmSource: { how: `Assignment ${action} ${member}: ${setting}; receiver from ${maker.path} at ${maker.file}:${maker.line}` },
        reach: fn ? use.reach : { status: "top-level", from: "<module>", functions: [], entries: [] },
      }, node);
    }
    return sites;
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
          const forwarded = forwardedReceiver(target, node, null, 18, { left: 256 });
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
        const path = modeledMethod(result?.path ?? null, name, call.receiverType, libraries, result?.args);
        const typed = path ? null : pyDeclaredMethod(object, name, libraries);
        if (path) {
          call.fullPath = path;
          call.via = call.receiverType ? "guarded-type" : "modeled-result";
          const made = callOrigin(node, path);
          if (modeledResult(path, libraries, made.args)) origins.set(key(node), made);
        } else if (typed && (modeledResult(typed, libraries) || modeledArgumentDependent(typed, libraries))) {
          call.fullPath = typed;
          call.via = "declared-type";
          if (modeledResult(typed, libraries)) origins.set(key(node), callOrigin(node, typed));
        }
      }
    }
  }
  return propertyWrites();
}
