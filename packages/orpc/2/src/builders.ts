import type { SgNode } from "codemod/ast-grep";
import { apiNamed } from "./bindings.ts";
import { argumentsOf, constValueOf, functionOf, returnedExpression, stringValue, unwrap, where } from "./syntax.ts";

/**
 * Builder methods of oRPC 2 (`os`, `implement(contract)` and the builders they
 * return). `route` comes from `@orpc/openapi/extensions/route`, `callable` from
 * `@orpc/server/extensions/callable` and `actionable` from `@orpc/next`'s
 * extension; they are read wherever they are written.
 */
export const BUILDER_METHODS: ReadonlySet<string> = new Set([
  "$config", "$context", "use", "errors", "meta", "input", "output", "handler", "router", "lazy", "middleware",
  "route", "callable", "actionable",
]);
/** Contract builder methods (`oc` from `@orpc/contract`); `route` comes from the route extension. */
export const CONTRACT_METHODS: ReadonlySet<string> = new Set(["errors", "meta", "input", "output", "router", "route"]);

export type BuilderKind = "os" | "implement" | "contract";

/** One builder call in a chain, from the root builder on (bases first). */
export interface Step {
  method: string;
  /** The call expression. */
  node: SgNode;
  /** Its arguments. */
  argNodes: SgNode[];
}

/** A builder expression resolved back to `os`, `implement(contract)` or `oc`, through consts and functions in any file. */
export interface Chain {
  kind: BuilderKind;
  /** The `os`/`oc` name or the `implement(...)` call the chain starts from. */
  rootNode: SgNode;
  /** The contract passed to `implement`, for `implement` chains. */
  contractNode: SgNode | null;
  /** Router keys walked on an implementer (`impl.planet.find` → `["planet", "find"]`). */
  contractPath: string[];
  steps: Step[];
}

const MAX_DEPTH = 24;
const CACHE = "__orpcChain";

/** The builder chain an expression is, or null when it isn't an oRPC builder. */
export function chainOf(expr: SgNode | null | undefined, depth = 0): Chain | null {
  if (!expr || depth > MAX_DEPTH) return null;
  const node = unwrap(expr);
  const holder = node as unknown as Record<string, Chain | null | undefined>;
  if (holder[CACHE] !== undefined) return holder[CACHE]!;
  const chain = compute(node, depth);
  holder[CACHE] = chain;
  return chain;
}

function compute(node: SgNode, depth: number): Chain | null {
  const kind = node.kind();
  if (kind === "identifier" || kind === "member_expression") {
    const root = apiNamed(node, "os", "oc");
    if (root) return { kind: root === "os" ? "os" : "contract", rootNode: node, contractNode: null, contractPath: [], steps: [] };
  }
  if (kind === "identifier") return chainOf(constValueOf(node), depth + 1);
  if (kind === "member_expression") {
    const object = node.field("object");
    const property = node.field("property")?.text();
    const base = chainOf(object, depth + 1);
    if (base?.kind === "implement" && property && !BUILDER_METHODS.has(property)) {
      return { ...base, contractPath: [...base.contractPath, property] };
    }
    return null;
  }
  if (kind !== "call_expression") return null;
  const callee = node.field("function");
  if (!callee) return null;
  if (callee.kind() === "member_expression") {
    const method = callee.field("property")?.text() ?? "";
    const base = chainOf(callee.field("object"), depth + 1);
    if (base) {
      const methods = base.kind === "contract" ? CONTRACT_METHODS : BUILDER_METHODS;
      if (!methods.has(method)) return null;
      return { ...base, steps: [...base.steps, { method, node, argNodes: argumentsOf(node) }] };
    }
  }
  if (apiNamed(callee, "implement")) {
    return { kind: "implement", rootNode: node, contractNode: argumentsOf(node)[0] ?? null, contractPath: [], steps: [] };
  }
  const fn = functionOf(callee);
  if (fn) return chainOf(returnedExpression(fn), depth + 1);
  return null;
}

/** The outermost builder call `node` is part of (the `.handler(...)` of `os.input(x).handler(...)`, from `input(x)`). */
export function outermostChain(node: SgNode): SgNode {
  let current = node;
  for (;;) {
    const member = current.parent();
    const call = member?.parent();
    if (member?.kind() !== "member_expression" || call?.kind() !== "call_expression" || !member.field("object")?.equals(current)) return current;
    const method = member.field("property")?.text() ?? "";
    if (!BUILDER_METHODS.has(method)) return current;
    current = call;
  }
}

/** The last step named `method` in a chain. */
export function lastStep(chain: Chain, ...methods: string[]): Step | null {
  for (let i = chain.steps.length - 1; i >= 0; i--) if (methods.includes(chain.steps[i]!.method)) return chain.steps[i]!;
  return null;
}

/** The steps of a chain written in the same expression as `node` (not inherited from a base builder). */
export function localSteps(chain: Chain, node: SgNode): Step[] {
  const range = node.range();
  const file = node.getRoot().filename();
  return chain.steps.filter((s) => {
    const r = s.node.range();
    return s.node.getRoot().filename() === file && r.start.index >= range.start.index && r.end.index <= range.end.index;
  });
}

export { stringValue, where };
