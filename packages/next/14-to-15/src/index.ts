// @codemod-models/next-14-to-15: helpers that rewrite Next.js 14 code into Next.js 15 code.
// Each reads with the Next.js 14 model and writes with the Next.js 15 one,
// which is created with { checkVersion: false } because the app's
// package.json still declares 14 until the migration bumps it.
import type { Edit, SgNode } from "codemod/ast-grep";
import { code, insertBefore } from "codemod/ast-edit";
import { next as next14 } from "@codemod-models/next-14";
import { next as next15 } from "@codemod-models/next-15";

/**
 * Awaits every request API the file reads synchronously (`cookies().get()`,
 * `params.id`), which Next.js 15 makes asynchronous, and makes the functions
 * around them async. Throws, naming the file and line, for a read it can't
 * await safely: in a client component, or in a function Next.js doesn't call
 * itself. Throws too when the file's app isn't on Next.js 14.
 *
 * ```ts
 * commitChanges(migrateRequestApis(root));
 * ```
 */
export function migrateRequestApis(node: SgNode): Edit[] {
  // The 14 model throws for an app that isn't on 14; what it finds, the 15 model edits.
  next14().findRequestApis(node);
  const model = next15({ checkVersion: false });
  const edits = [
    ...model.awaitRequestApis(node, { unwrapProps: true, reviewPassedProps: true }),
    ...model.promiseRouteProps(node, { reviewUnknownProps: true }),
  ];
  const route = model.routeOf(node);
  if (route?.router === "app" && model.findSegmentConfig(node).some((config) => config.key === "runtime" && config.value === "experimental-edge")) {
    edits.push(...model.setSegmentConfig(node, "runtime", '"edge"'));
  }
  return edits;
}

const TODO_TAG = "TODO(next15-async-request)";
const TODO = {
  client: "Client Component boundary; keep it synchronous and review async request API/props (React.use or server-owned access).",
  helper: "Sync request helper; make it async and await its callers, or resolve the request value in the server caller and pass it in.",
  props: "Review the async route props contract: update the props type and unwrap params/searchParams before handing the value to callers that expect plain props.",
  review: "Review unresolved async request API usage; unwrap with await in a Server Component or async handler.",
};

/**
 * A `/* TODO(next15-async-request): ... *\/` comment at the top of the file
 * (under its directives) for a file `migrateRequestApis` threw on, saying
 * what to look at: a client component, a synchronous helper, or a read it
 * couldn't place (a callback, the module's top level). Nothing when the file
 * has the comment already.
 *
 * ```ts
 * try { commitChanges(migrateRequestApis(root)); }
 * catch (error) { commitChanges(requestApiTodo(root, String(error))); }
 * ```
 */
export function requestApiTodo(node: SgNode, error: string): Edit[] {
  const root = node.getRoot().root();
  if (root.text().includes(TODO_TAG)) return [];
  let text = TODO.review;
  if (error.includes("in a client component")) text = TODO.client;
  else if (error.includes("async route props")) text = TODO.props;
  else if (error.includes("doesn't call itself")) {
    const reads = next14({ checkVersion: false }).findRequestApis(root).filter((use) => use.access === "read" && use.functionNode);
    const nested = reads.some((use) => use.functionNode!.ancestors().some((a) => FUNCTIONS.includes(String(a.kind()))));
    text = nested ? TODO.review : TODO.helper;
  }
  const statements = root.children().filter((c) => c.isNamed() && c.kind() !== "comment" && c.kind() !== "hash_bang_line");
  let i = 0;
  while (i < statements.length && statements[i].kind() === "expression_statement" && statements[i].child(0)?.kind() === "string") i++;
  const first = statements[i];
  if (!first) return [];
  return [insertBefore(first, code(`/* ${TODO_TAG}: ${text} */`))];
}

const FUNCTIONS = ["function_declaration", "function_expression", "arrow_function", "method_definition", "generator_function_declaration", "generator_function"];
