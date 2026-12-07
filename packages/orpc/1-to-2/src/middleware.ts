import { replace } from "codemod/ast-edit";
import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { orpc as orpc1 } from "@codemod-models/orpc-1";
import { argumentsOf, empty, isFunction, note, unwrap, type Migration } from "./syntax.ts";

/** The middleware functions defined in a file: `.middleware(fn)` and functions given to a builder's `.use(fn)`. */
function middlewareFunctions(root: SgNode, model: ReturnType<typeof orpc1>): SgNode[] {
  const fns = model.findMiddlewares(root).map((m) => m.fnNode).filter((n): n is SgNode => !!n && isFunction(n));
  for (const call of root.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression", has: { field: "property", regex: "^(use|concat)$" } } } })) {
    const chain = model.chainOf(call);
    if (!chain?.steps.at(-1)?.node.equals(call)) continue;
    const fn = argumentsOf(call)[0];
    if (fn && isFunction(fn)) fns.push(unwrap(fn));
  }
  return fns.map(unwrap);
}

function language(root: SgNode) {
  const file = root.getRoot().filename();
  return file.endsWith(".tsx") ? "tsx" : file.endsWith(".jsx") ? "jsx" : /\.[mc]?js$/.test(file) ? "javascript" : "typescript";
}

/**
 * A middleware's third parameter is `done` in oRPC 2, called with an object:
 * `(opts, input, output) => output(value)` becomes
 * `(opts, input, done) => done({ output: value })`. A parameter with another
 * name keeps it. Other uses of the parameter are reported.
 */
export function migrateMiddlewareOutput(root: SgNode): Migration {
  const out = empty();
  const model = orpc1({ checkVersion: false });
  const seen = new Set<string>();
  for (const fn of middlewareFunctions(root, model)) {
    if (seen.has(fn.key())) continue;
    seen.add(fn.key());
    const params = fn.field("parameters")?.children().filter((c) => c.isNamed() && c.kind() !== "comment") ?? [];
    const third = params[2];
    const id = third ? (third.field("pattern") ?? third) : null;
    if (!third || id?.kind() !== "identifier") {
      if (third) out.manual.push(note(third, "a middleware's third parameter is done({ output }) in oRPC 2; rewrite this one by hand"));
      continue;
    }
    const name = id.text();
    const body = fn.field("body");
    const takesDone = name === "output" && !body?.find({ rule: { kind: "identifier", regex: "^done$" } });
    const to = takesDone ? "done" : name;
    if (takesDone) out.changes.push(replace(id, "done"));
    for (const ref of body?.findAll({ rule: { kind: "identifier", regex: `^${name}$` } }) ?? []) {
      if (!refersTo(ref, id, root)) continue;
      const call = ref.parent();
      const args = call?.kind() === "call_expression" && call.field("function")?.equals(ref) ? argumentsOf(call) : null;
      if (args?.length === 1) {
        out.changes.push(replace(call!.field("arguments")!, `({ output: ${args[0]!.text()} })`));
        if (takesDone) out.changes.push(replace(ref, "done"));
      } else {
        if (takesDone) out.changes.push(replace(ref, "done"));
        out.manual.push(note(ref, `${to} takes { output } in oRPC 2; check this use`));
      }
    }
  }
  return out;
}

function refersTo(ref: SgNode, param: SgNode, root: SgNode): boolean {
  try {
    const def = symbols(language(root)).definition.get(ref)?.[0]?.node;
    return !def || def.equals(param) || def.range().start.index === param.range().start.index;
  } catch {
    return true;
  }
}
