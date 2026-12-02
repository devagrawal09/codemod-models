import type { SgNode } from "codemod/ast-grep";
import { BUILDER_METHODS, chainOf, lastStep, localSteps, outermostChain, type BuilderKind, type Step } from "./builders.ts";
import { propertiesOf, stringValue, unwrap } from "./syntax.ts";

/** A procedure: a builder chain ending in `.handler(fn)`, or a contract procedure built with `oc`. */
export interface Procedure {
  /** The whole expression (`protectedProcedure.input(s).handler(fn)`). */
  node: SgNode;
  builder: BuilderKind;
  /** Where the expression starts in this file: `os`, a base builder's name, or `implement(...)`'s key path. */
  baseNode: SgNode;
  /** The function passed to `.handler`; null for a contract procedure. */
  handlerNode: SgNode | null;
  /** The schema of the last `.input` or `.output` in the chain, bases included. */
  inputNode: SgNode | null;
  outputNode: SgNode | null;
  /** The object passed to the last `.route`, and its method and path when written as strings. */
  routeNode: SgNode | null;
  method: string | null;
  path: string | null;
  /** Arguments of every `.meta`, `.errors` and `.use` in the chain, bases first. */
  metaNodes: SgNode[];
  errorsNodes: SgNode[];
  middlewareNodes: SgNode[];
  /** The contract router keys an implementer procedure implements (`impl.planet.find.handler` → `planet.find`). */
  contractPath: string | null;
  /** Calls written in this expression, in order, by method name (`input`, `use`, `route`, …). */
  localMethods: string[];
}

/** Every procedure in `node`'s subtree. */
export function findProcedures(node: SgNode): Procedure[] {
  const out: Procedure[] = [];
  const seen = new Set<string>();
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    if (!BUILDER_METHODS.has(call.field("function")!.field("property")?.text() ?? "")) continue;
    const record = procedureAt(call);
    if (!record || seen.has(record.node.key())) continue;
    seen.add(record.node.key());
    out.push(record);
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The procedure a call or name expression is, or null. */
export function procedureAt(expr: SgNode): Procedure | null {
  const node = unwrap(expr);
  if (node.kind() !== "call_expression") return null;
  const outer = outermostChain(node);
  if (!outer.equals(node)) return null;
  const chain = chainOf(node);
  if (!chain) return null;
  const handler = lastStep(chain, "handler");
  if (chain.kind !== "contract" && !handler) return null;
  if (chain.kind === "contract" && !lastStep(chain, "input", "output", "route", "errors", "meta")) return null;
  if (chain.kind === "contract" && lastStep(chain, "router")) return null;
  if (lastStep(chain, "router", "lazy", "middleware")?.node.equals(node)) return null;
  return record(node, chain.kind, chain.steps, chain.contractPath);
}

function record(node: SgNode, builder: BuilderKind, steps: Step[], contractPath: string[]): Procedure {
  const local = localSteps({ kind: builder, rootNode: node, contractNode: null, contractPath, steps }, node);
  const pick = (m: string) => {
    for (let i = steps.length - 1; i >= 0; i--) if (steps[i]!.method === m) return steps[i]!;
    return null;
  };
  const route = pick("route")?.argNodes[0] ?? null;
  const routeObject = route ? unwrap(route) : null;
  const prop = (k: string) => stringValue(propertiesOf(routeObject).find((p) => p.key === k)?.value ?? null);
  let base: SgNode = local[0]?.node ?? node;
  while (base.kind() === "call_expression" && base.field("function")?.kind() === "member_expression") base = base.field("function")!.field("object")!;
  return {
    node,
    builder,
    baseNode: base,
    handlerNode: pick("handler")?.argNodes[0] ?? null,
    inputNode: pick("input")?.argNodes[0] ?? null,
    outputNode: pick("output")?.argNodes[0] ?? null,
    routeNode: routeObject?.kind() === "object" ? routeObject : route,
    method: prop("method"),
    path: prop("path"),
    metaNodes: steps.filter((s) => s.method === "meta").flatMap((s) => s.argNodes.slice(0, 1)),
    errorsNodes: steps.filter((s) => s.method === "errors").flatMap((s) => s.argNodes.slice(0, 1)),
    middlewareNodes: steps.filter((s) => s.method === "use" || s.method === "concat").flatMap((s) => s.argNodes.slice(0, 1)),
    contractPath: contractPath.length ? contractPath.join(".") : null,
    localMethods: local.map((s) => s.method),
  };
}

/** The procedure `node` is inside of (its expression, handler or schema), or null. */
export function procedureOf(node: SgNode): Procedure | null {
  for (const n of [node, ...node.ancestors()]) {
    if (n.kind() !== "call_expression") continue;
    const p = procedureAt(outermostChain(n));
    if (p) return p;
  }
  return null;
}

/** A middleware made with `.middleware(fn)` on a builder. */
export interface Middleware {
  node: SgNode;
  /** The function. */
  fnNode: SgNode | null;
  /** The const it is assigned to, if any. */
  nameNode: SgNode | null;
}

/** Every `os.middleware(fn)` (or a builder's `.middleware(fn)`) in `node`'s subtree. */
export function findMiddlewares(node: SgNode): Middleware[] {
  const out: Middleware[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression", has: { field: "property", regex: "^middleware$" } } } })) {
    const chain = chainOf(call);
    if (!chain || lastStep(chain, "middleware")?.node.equals(call) !== true) continue;
    const parent = call.parent();
    out.push({ node: call, fnNode: chain.steps.at(-1)!.argNodes[0] ?? null, nameNode: parent?.kind() === "variable_declarator" ? parent.field("name") : null });
  }
  return out;
}
