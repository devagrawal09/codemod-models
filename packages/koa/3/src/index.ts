import type { SgNode } from "codemod/ast-grep";
import { callGraph, symbols, type FlowMeta } from "codemod/semantic";
import { securityFacts } from "@codemod-models/security-facts-1";

type Language = "javascript" | "typescript" | "tsx";
const { args, enclosingFn, named, unwrap, strVal } = securityFacts().syntax;
const MODULES = new Set(["koa", "koa-router", "@koa/router"]);
const VERBS = new Set(["get", "post", "put", "patch", "delete", "del", "head", "options", "all", "connect", "trace"]);
const FNS = new Set(["arrow_function", "function_expression", "function_declaration"]);
const METHODS = new Set([...VERBS, "use", "routes", "allowedMethods"]);
const reserved = new Set([
  "__proto__", "constructor", "prototype", "app", "req", "res", "request", "response", "originalUrl", "state",
  "status", "body", "message", "length", "type", "lastModified", "etag", "header", "headers", "url", "path",
  "method", "query", "querystring", "search", "host", "hostname", "href", "ip", "ips", "fresh", "stale",
  "socket", "secure", "protocol", "idempotent", "origin", "subdomains", "cookies", "respond", "params",
  "router", "routerPath", "routerName", "_matchedRoute", "_matchedRouteName", "matched", "routeMatched",
]);
const plain = (n: SgNode | null | undefined) => n?.kind() === "identifier" ? n : null;
const children = (n: SgNode | null | undefined) => named(n ?? null);
const optional = (n: SgNode | null | undefined) => n?.field("optional_chain");
const member = (n: SgNode | null | undefined) =>
  n?.kind() === "member_expression" && !optional(n) && n.field("property")?.kind() === "property_identifier" ? n.field("property")!.text() : null;
const param = (n: SgNode | null | undefined) => plain(n) ?? plain(n?.field("pattern"));
const params = (fn: SgNode) => fn.field("parameter") ? [fn.field("parameter")!] : children(fn.field("parameters"));
const at = (n: SgNode) => n.range().start.index;
const sameFile = (a: SgNode, b: SgNode) => a.getRoot().filename() === b.getRoot().filename();
const constDecl = (n: SgNode | null | undefined) => n?.kind() === "variable_declarator" &&
  n.parent()?.children().some((part) => part.kind() === "const") && plain(n.field("name")) ? n : null;

export interface MiddlewareChain {
  /** Allocation of the app/router; separate calls on a router are separate chains. */
  receiver: SgNode;
  registration: SgNode;
  /** The caller of a local rest-forwarding registration helper, if any. */
  invocation: SgNode;
  /** Holes retain position but block provenance across opaque middleware. */
  handlers: (SgNode | null)[];
}

export interface ContextRead {
  chain: MiddlewareChain;
  handler: SgNode;
  read: SgNode;
  /** Null is explicit: a registered occurrence has no proven incoming value. */
  value: SgNode | null;
}

export const contextFlowMeta: FlowMeta = { kind: "expression", via: "store", index: null, name: null, boundary: true };

/** Koa's continuation model, shared by Koa application stacks and its router family. */
export function koa(language: Language) {
  const { definition, references } = symbols(language);
  const graph = callGraph(language);
  const def = (ident: SgNode) => {
    const hits = definition.get(ident);
    return hits?.length === 1 ? hits[0]!.node : null;
  };
  const binding = (use: SgNode, declaration: SgNode) => {
    const hits = definition.get(use);
    return hits?.length === 1 && Boolean((hits[0]!.nameNode ?? hits[0]!.node).equals(declaration));
  };
  const declaration = (ident: SgNode) => {
    const node = def(ident);
    return node?.parent()?.field("name")?.equals(node) ? node.parent() : node;
  };
  const constValue = (use: SgNode) => {
    const decl = constDecl(declaration(use));
    return decl && (!sameFile(decl, use) || at(decl) < at(use)) ? unwrap(decl.field("value")) : null;
  };
  const isRequire = (node: SgNode) => {
    const fn = node.field("function");
    return node.kind() === "call_expression" && !optional(node) && fn?.text() === "require" && !def(fn) && args(node).length === 1;
  };
  const imported = (value: SgNode | null, depth = 0): string | null => {
    if (!value || depth > 6) return null;
    if (isRequire(value)) return strVal(args(value)[0]);
    if (!plain(value)) return null;
    const node = def(value);
    const imp = node?.ancestors().find((n) => n.kind() === "import_statement");
    if (imp && !/^import\s+type\b/.test(imp.text())) {
      const clause = node?.kind() === "import_clause" ? node : node?.parent();
      const spec = node?.kind() === "import_specifier" ? node : node?.parent();
      if (clause?.kind() === "import_clause" && children(clause).some((part) => part.kind() === "identifier") ||
          spec?.kind() === "import_specifier" && spec.field("name")?.text() === "default") return strVal(imp.field("source"));
    }
    return imported(constValue(value), depth + 1);
  };
  const receiverOf = (node: SgNode | null, depth = 0): { node: SgNode; module: string } | null => {
    if (!node || depth > 6) return null;
    if (node.kind() === "new_expression") {
      const module = imported(unwrap(node.field("constructor")));
      return module && MODULES.has(module) ? { node, module } : null;
    }
    if (!plain(node)) return null;
    return receiverOf(constValue(node), depth + 1);
  };
  const writeTarget = (node: SgNode): boolean => {
    let current = node;
    for (const parent of node.ancestors()) {
      const kind = String(parent.kind());
      if (["assignment_expression", "augmented_assignment_expression"].includes(kind)) return Boolean(parent.field("left")?.equals(current));
      if (kind === "update_expression" || (kind === "unary_expression" && parent.children().some((n) => n.kind() === "delete"))) return true;
      if (!["member_expression", "subscript_expression", "parenthesized_expression", "object_pattern", "array_pattern", "pair_pattern", "rest_pattern"].includes(kind)) return false;
      current = parent;
    }
    return false;
  };
  const stableBinding = (decl: SgNode, depth = 0): boolean => {
    if (depth > 6) return false;
    return (references.get(decl) ?? []).every(({ node: use }) => {
      if (use.equals(decl)) return true;
      const parent = use.parent();
      if (parent?.kind() === "member_expression" && parent.field("object")?.equals(use)) {
        const name = member(parent);
        const call = parent.parent();
        return Boolean(name && METHODS.has(name) && !writeTarget(parent) && call?.kind() === "call_expression" &&
          call.field("function")?.equals(parent));
      }
      const alias = constDecl(parent);
      return Boolean(alias?.field("value")?.equals(use) && stableBinding(alias.field("name")!, depth + 1));
    });
  };
  const stableReceiver = (node: SgNode | null, depth = 0): boolean => {
    if (!node || depth > 6) return false;
    if (node.kind() === "new_expression") return true;
    if (!plain(node)) return false;
    const decl = def(node);
    // Ignore normal method calls, but not replaced methods, explicit middleware
    // array writes, computed mutation/escapes, or a new alias of unknown use.
    if (!decl || !stableBinding(decl)) return false;
    return stableReceiver(constValue(node), depth + 1);
  };
  const handler = (expression: SgNode | null, depth = 0): SgNode | null => {
    const node = unwrap(expression);
    if (!node || depth > 8) return null;
    if (FNS.has(String(node.kind()))) return node;
    if (!plain(node)) return null;
    const decl = declaration(node);
    if (decl?.kind() === "function_declaration") {
      const name = decl.field("name");
      if (name && !(references.get(name) ?? []).some(({ node: use }) => writeTarget(use))) return decl;
    }
    return handler(constValue(node), depth + 1);
  };
  const expand = (list: SgNode[], depth = 0): (SgNode | null)[] => {
    if (depth > 5) return [null];
    return list.flatMap((item): (SgNode | null)[] => {
      if (item.kind() !== "spread_element") return [handler(item)];
      const operand = unwrap(children(item)[0]);
      const value = operand && plain(operand) ? constValue(operand) : operand;
      const decl = operand && plain(operand) ? def(operand) : null;
      if (decl && (references.get(decl) ?? []).some(({ node: use }) =>
        !use.equals(decl) && use.parent()?.kind() !== "spread_element")) return [null];
      if (value?.kind() !== "array") return [null];
      return expand(children(value), depth + 1);
    });
  };
  const text = (node: SgNode | undefined): string | null => {
    if (node?.kind() === "regex") return "/";
    return strVal(node);
  };
  const routeOffset = (values: SgNode[]) => {
    const first = text(values[0]);
    const second = text(values[1]);
    if (first?.startsWith("/") || values[0]?.kind() === "array") return 1;
    if (first !== null && second?.startsWith("/")) return 2;
    return null;
  };
  const frame = (site: SgNode, owner: SgNode): SgNode[] | null => {
    if (optional(site) || optional(site.field("function"))) return null;
    const edges = (graph.callees.get(site) ?? []).filter((edge) => edge.via !== "callback");
    const written = args(site);
    return edges.length === 1 && edges[0]!.via === "direct" && edges[0]!.node.equals(owner) &&
      written.every((arg) => arg.kind() !== "spread_element") ? written : null;
  };

  function chains(root: SgNode): MiddlewareChain[] {
    const routes: MiddlewareChain[] = [];
    const apps = new Map<string, MiddlewareChain[]>();
    for (const call of root.findAll({ rule: { kind: "call_expression" } })) {
      if (optional(call)) continue;
      const callee = call.field("function");
      const verb = member(callee);
      if (!verb || (!VERBS.has(verb) && verb !== "use")) continue;
      const object = unwrap(callee?.field("object"));
      const receiver = receiverOf(object);
      if (!receiver || !stableReceiver(object)) continue;
      const values = args(call);
      const add = (invocation: SgNode, handlers: (SgNode | null)[]) =>
        routes.push({ receiver: receiver.node, registration: call, invocation, handlers });
      if (receiver.module === "koa") {
        if (verb !== "use") continue;
        const key = receiver.node.key();
        const slots = apps.get(key) ?? [];
        slots.push({ receiver: receiver.node, registration: call, invocation: call, handlers: values.length === 1 ? [handler(values[0]!)] : [null] });
        apps.set(key, slots);
      } else if (verb !== "use") {
        const offset = routeOffset(values);
        if (offset !== null) {
          add(call, expand(values.slice(offset)));
          continue;
        }
        // A local registration helper with plain path/name parameters and a
        // trailing, unmodified rest tuple. Each exact call is its own route.
        const owner = enclosingFn(call);
        const formals = owner ? params(owner) : [];
        const spread = values.at(-1);
        const operand = spread?.kind() === "spread_element" ? plain(children(spread)[0]) : null;
        const rest = formals.at(-1);
        const restName = rest?.kind() === "rest_pattern" ? plain(children(rest)[0]) :
          rest?.field("pattern")?.kind() === "rest_pattern" ? plain(children(rest.field("pattern"))[0]) : null;
        if (!owner || !operand || !restName || !binding(operand, restName) ||
            (references.get(restName) ?? []).some(({ node }) => !node.equals(restName) && !node.equals(operand))) continue;
        for (const edge of graph.callers.get(owner) ?? []) {
          const actual = edge.site && frame(edge.site, owner);
          if (!actual || actual.length < formals.length - 1) continue;
          const positional = values.slice(0, -1).map((node) => {
            const index = formals.slice(0, -1).findIndex((formal) => {
              const name = param(formal);
              return name && plain(node) && binding(node, name) &&
                !(references.get(name) ?? []).some(({ node: use }) => writeTarget(use));
            });
            return index < 0 ? node : actual[index]!;
          });
          const actualOffset = routeOffset(positional);
          if (actualOffset !== null) add(edge.site!, [
            ...expand(values.slice(actualOffset, -1)), ...expand(actual.slice(formals.length - 1)),
          ]);
        }
      }
    }
    for (const slots of apps.values()) {
      slots.sort((a, b) => at(a.registration) - at(b.registration));
      // A registration inside another scope can interleave anywhere. Only
      // merge these calls when all visible uses are straight-line siblings.
      const [first] = slots;
      if (first && slots.every((slot) => {
        const stmt = slot.registration.parent();
        return stmt?.kind() === "expression_statement" && Boolean(stmt.parent()?.equals(receiverScope(slot.receiver)!));
      })) routes.push({ ...first, handlers: slots.flatMap((slot) => slot.handlers) });
      else routes.push(...slots);
    }
    return routes;
  }
  const receiverScope = (receiver: SgNode) => {
    const decl = constDecl(receiver.parent());
    return decl?.parent()?.parent();
  };

  function contextReads(chain: MiddlewareChain): ContextRead[] {
    const result: ContextRead[] = [];
    const inherited = new Map<string, SgNode>();
    for (const handler of chain.handlers) {
      const formals = handler ? params(handler) : [];
      const ctx = param(formals[0]);
      const next = param(formals[1]);
      if (!handler || !ctx) { inherited.clear(); continue; }
      const body = handler.field("body");
      const keyOf = (node: SgNode | null) => {
        const key = member(node);
        const object = unwrap(node?.field("object"));
        return key && !reserved.has(key) && object && plain(object) && binding(object, ctx) ? key : null;
      };
      // Track only expressions evaluated before a call/control effect. An
      // opaque expression cannot let an inherited value leak to later reads.
      const read = (expression: SgNode | null): boolean => {
        if (expression?.kind() === "await_expression") {
          read(children(expression)[0] ?? null);
          return false;
        }
        const node = unwrap(expression);
        if (!node) return true;
        const key = keyOf(node);
        if (key) {
          result.push({ chain, handler, read: node, value: inherited.get(key) ?? null });
          return true;
        }
        const kind = String(node.kind());
        if (kind === "member_expression" && !optional(node)) {
          read(node.field("object"));
          return false; // A getter on an arbitrary value can run code.
        }
        if ((kind === "call_expression" || kind === "new_expression") && !optional(node)) {
          const fn = unwrap(node.field(kind === "new_expression" ? "constructor" : "function"));
          const pureCallee = read(fn);
          if (pureCallee) for (const arg of args(node)) if (!read(arg)) break;
          return false;
        }
        return ["identifier", "this", "number", "string", "true", "false", "null", "undefined"].includes(kind);
      };
      const isNext = (node: SgNode | null) => {
        const target = plain(node?.field("function"));
        return next && target && node?.kind() === "call_expression" && !optional(node) &&
          !args(node).length && binding(target, next) &&
          !(references.get(next) ?? []).some(({ node: use }) => !use.equals(next) && !use.equals(target));
      };
      const statements = body?.kind() === "statement_block" ? children(body) : body ? [body] : [];
      let forwards = false;
      for (const [index, stmt] of statements.entries()) {
        const kind = stmt.kind();
        const expr = unwrap(kind === "return_statement" || kind === "expression_statement" ? children(stmt)[0] : stmt);
        if (isNext(expr)) {
          // Bare next() with following code can race its downstream async
          // work. An awaited next or return next starts downstream first.
          const awaited = (kind === "expression_statement" ? children(stmt)[0] : stmt)?.kind() === "await_expression";
          forwards = kind === "return_statement" || awaited || index === statements.length - 1;
          break;
        }
        if (kind === "lexical_declaration") {
          if (children(stmt).every((decl) => plain(decl.field("name")) && read(decl.field("value")))) continue;
        } else if (expr?.kind() === "assignment_expression" && expr.children().some((n) => n.kind() === "=")) {
          const key = keyOf(expr.field("left"));
          const rhs = expr.field("right");
          if (key && rhs) {
            if (!read(rhs)) inherited.clear();
            inherited.set(key, rhs);
            continue;
          }
        } else {
          read(expr);
        }
        break;
      }
      if (!forwards) inherited.clear();
    }
    return result;
  }

  return { chains, contextReads };
}
