import { type Edit, type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { code, freshName, remove, replace } from "codemod/ast-edit";
import { hono as hono3, type Adapter, type AppUse, type ContextUse, type Middleware } from "@codemod-models/hono-3";
import { ADAPTERS, MODULE_OF } from "@codemod-models/hono-4";
import { importName, isPure, receiverOf, unquote, where } from "./util.ts";

export type Change = Edit;

// Reads see the Hono 3 code; the entry points the edits import from come from the Hono 4 model.
const { findAdapters, findAppUses, findContextUses, findMiddleware } = hono3();

/** Members of `c.req` that Hono 4 only has on the raw Request (`c.req.raw.headers`). */
const RAW_REQUEST = new Set(["headers", "body", "bodyUsed", "integrity", "keepalive", "referrer", "signal"]);

function helper(node: SgNode, name: keyof typeof MODULE_OF): { name: string; edits: Change[] } {
  return importName(node, MODULE_OF[name], name);
}

/** `helper(c, ...args)` in place of a context method call. */
function contextHelper(use: ContextUse, name: keyof typeof MODULE_OF): Change[] {
  const { name: local, edits } = helper(use.node, name);
  const template = use.argNodes.length ? `${local}($C, $ARGS)` : `${local}($C)`;
  return [...edits, replace(use.node, code(template, { C: use.contextNode, ARGS: use.argNodes }))];
}

/** Why `migrateContextUse` can't rewrite a use, or null when it can (or there is nothing to rewrite). */
export function contextUseProblem(use: ContextUse): string | null {
  if (use.called && (use.member === "stream" || use.member === "streamText") && use.argNodes.length > 1) {
    return `${where(use.node)}: c.${use.member}() with a status or headers; Hono 4's ${use.member}(c, cb) takes neither, so set them with c.status() and c.header() before it`;
  }
  return null;
}

/**
 * A context use Hono 4 removed, rewritten: `c.jsonT()` → `c.json()`;
 * `c.stream(cb)` and `c.streamText(cb)` → `stream(c, cb)` and `streamText(c, cb)`
 * from `hono/streaming`; `c.cookie(...)` → `setCookie(c, ...)` and
 * `c.req.cookie(...)` → `getCookie(c, ...)` from `hono/cookie`; `c.runtime` →
 * `getRuntimeKey()` from `hono/adapter`; `c.req.headers` (and `body`, `signal`...)
 * → `c.req.raw.headers`. Other uses give no changes. Throws where
 * `contextUseProblem` names a problem.
 */
export function migrateContextUse(use: ContextUse): Change[] {
  const problem = contextUseProblem(use);
  if (problem) throw new Error(problem);
  if (use.called && use.member === "jsonT") {
    const member = use.node.field("function")!;
    return [replace(member, code("$OBJECT.json", { OBJECT: member.field("object") }))];
  }
  if (use.called && (use.member === "stream" || use.member === "streamText")) return contextHelper(use, use.member);
  if (use.called && use.member === "cookie") return contextHelper(use, "setCookie");
  if (use.called && use.member === "req.cookie") return contextHelper(use, "getCookie");
  if (use.member === "runtime" && !use.called) {
    const { name, edits } = helper(use.node, "getRuntimeKey");
    return [...edits, replace(use.node, code(`${name}()`))];
  }
  const [head, member] = use.member.split(".");
  if (head === "req" && RAW_REQUEST.has(member) && !use.called) {
    const request = use.node.field("object")!;
    return [replace(request, code("$REQ.raw", { REQ: request }))];
  }
  return [];
}

/** Why `migrateAppUse` can't rewrite a use, or null when it can. */
export function appUseProblem(use: AppUse): string | null {
  if (use.member === "handleEvent" && use.callNode && !isPure(use.argNodes[0])) {
    return `${where(use.node)}: handleEvent() with an event that is not a plain name; call app.fetch(event.request, undefined, event) with the event in a const`;
  }
  return null;
}

/** Remove a call that returns its receiver: its statement, or its link in a chain. */
function removeCall(call: SgNode): Change[] {
  const receiver = receiverOf(call)!;
  const statement = call.parent();
  if (!receiver.is("call_expression") && statement?.is("expression_statement")) return [remove(statement)];
  return [replace(call, receiver)];
}

/**
 * An app member Hono 4 removed, rewritten: `app.head(...)` (which registered
 * nothing; GET answers HEAD) is removed; `app.route(path)` without an app →
 * `app.basePath(path)`; `app.showRoutes()` → `showRoutes(app)` and
 * `app.routerName` → `getRouterName(app)` from `hono/dev`;
 * `app.handleEvent(e)` → `app.fetch(e.request, undefined, e)`. Other uses give
 * no changes. Throws where `appUseProblem` names a problem.
 */
export function migrateAppUse(use: AppUse): Change[] {
  const problem = appUseProblem(use);
  if (problem) throw new Error(problem);
  const app = use.node.field("object")!;
  switch (use.member) {
    case "head":
      return use.callNode ? removeCall(use.callNode) : [];
    case "route":
      return use.callNode ? [replace(use.node, code("$APP.basePath", { APP: app }))] : [];
    case "showRoutes": {
      if (!use.callNode) return [];
      const { name, edits } = helper(use.node, "showRoutes");
      return [...edits, replace(use.callNode, code(`${name}($APP)`, { APP: app }))];
    }
    case "routerName": {
      if (use.callNode) return [];
      const { name, edits } = helper(use.node, "getRouterName");
      return [...edits, replace(use.node, code(`${name}($APP)`, { APP: app }))];
    }
    case "handleEvent": {
      if (!use.callNode) return [];
      const event = use.argNodes[0];
      return [replace(use.callNode, code("$APP.fetch($EVENT.request, undefined, $EVENT)", { APP: app, EVENT: event }))];
    }
    default:
      return [];
  }
}

/** Why `migrateMiddleware` can't rewrite a `use()`, or null when it can. */
export function middlewareProblem(middleware: Middleware): string | null {
  if (!middleware.pathNode && middleware.path === null && middleware.handlerNodes.length) {
    return `${where(middleware.node)}: use() with no path after a path built at runtime; Hono 4 runs it for every path, Hono 3 at that path, so write the path out`;
  }
  return null;
}

/**
 * What a person should check about the rewrite `migrateMiddleware` makes, or
 * null when it makes none: Hono 4 would run a path-less `use()` on every path,
 * which is likely what was meant.
 */
export function middlewareWarning(middleware: Middleware): string | null {
  if (middleware.pathNode || !middleware.handlerNodes.length || middlewareProblem(middleware)) return null;
  return `${where(middleware.node)}: use() had no path, so Hono 3 ran it only on ${JSON.stringify(middleware.fullPath ?? middleware.path)}; the migration writes ${JSON.stringify(middleware.path)} to keep that, and Hono 4 would run it on every path. If every path was meant, change it to "*"`;
}

/**
 * `use(handler)` with no path, given the path it registers at in Hono 3 (the
 * app's current path, `"/"` at first): `use("/", handler)`. The path is
 * relative to the app's base path, as in Hono 3, so `"/"` on
 * `basePath("/api")` still means `/api`. Hono 4 runs a path-less `use()` for
 * every path instead. `middlewareWarning` says what to check. Throws where
 * `middlewareProblem` names a problem.
 */
export function migrateMiddleware(middleware: Middleware): Change[] {
  if (middleware.pathNode || !middleware.handlerNodes.length) return [];
  const problem = middlewareProblem(middleware);
  if (problem) throw new Error(problem);
  return [replace(middleware.node, code(`$CALLEE(${JSON.stringify(middleware.path)}, $HANDLERS)`, { CALLEE: middleware.node.field("function"), HANDLERS: middleware.handlerNodes }))];
}

/** `handle(app, "/api")` (`hono/nextjs`, `hono/cloudflare-pages`) → `handle(new Hono().route("/api", app))`. Other adapters give no changes. */
export function migrateAdapter(adapter: Adapter): Change[] {
  if (adapter.kind !== "handle" || !adapter.pathNode || !adapter.appArgNode) return [];
  const { name, edits } = helper(adapter.node, "Hono");
  const template = `$HANDLE(new ${name}().route($PATH, $APP))`;
  return [...edits, replace(adapter.node, code(template, { HANDLE: adapter.node.field("function"), PATH: adapter.pathNode, APP: adapter.appArgNode }))];
}

/** The new context type's name, built as a node of `node`'s kind with its file's builders. */
function renamed(node: SgNode) {
  return node.getRoot().builder.build(node.kind(), "ApiGatewayRequestContextV2");
}

function langOf(node: SgNode): "typescript" | "tsx" | "javascript" | "jsx" {
  const name = node.getRoot().filename();
  if (/\.tsx$/.test(name)) return "tsx";
  if (/\.(mts|cts|ts)$/.test(name)) return "typescript";
  if (/\.jsx$/.test(name)) return "jsx";
  return "javascript";
}

/**
 * Imports Hono 4 moved: `hono/nextjs` → `hono/vercel`; the type
 * `LambdaFunctionUrlRequestContext` from `hono/aws-lambda` →
 * `ApiGatewayRequestContextV2` (the type it was an alias of), with its uses.
 */
export function migrateImports(root: SgNode): Change[] {
  const program = root.getRoot().root();
  const out: Change[] = [];
  if (!("hono/vercel" in ADAPTERS)) throw new Error("the Hono 4 model has no hono/vercel adapter");
  for (const statement of program.children().filter((s) => s.is("import_statement"))) {
    const source = statement.field("source")!;
    const module = unquote(source.text());
    if (module === "hono/nextjs") out.push(replace(source, code(source.text().replace("hono/nextjs", "hono/vercel"))));
    if (module !== "hono/aws-lambda") continue;
    for (const spec of statement.findAll({ rule: { kind: "import_specifier" } })) {
      const name = spec.field("name")!;
      if (name.text() !== "LambdaFunctionUrlRequestContext") continue;
      const alias = spec.field("alias");
      if (alias || freshName(program, "ApiGatewayRequestContextV2") !== "ApiGatewayRequestContextV2") {
        // Aliased, or the new name is taken: keep the local name.
        out.push(alias ? replace(name, renamed(name)) : replace(spec, code("ApiGatewayRequestContextV2 as LambdaFunctionUrlRequestContext")));
        continue;
      }
      out.push(replace(name, renamed(name)));
      for (const ref of symbols(langOf(name)).references.get(name) ?? []) {
        if (ref.node.key() === name.key()) continue;
        out.push(replace(ref.node, renamed(ref.node)));
      }
    }
  }
  return out;
}

const UNLINKED = new Set(["jsonT", "showRoutes", "routerName", "handleEvent"]);

/** What Hono 4 breaks in `root`'s file that no helper rewrites, each naming the file and line. */
export function findUpgradeProblems(root: SgNode): { node: SgNode; message: string }[] {
  const program = root.getRoot().root();
  const out: { node: SgNode; message: string }[] = [];
  const covered = new Set<string>();
  for (const use of findContextUses(program)) {
    covered.add(use.node.key());
    if (use.called) covered.add(use.node.field("function")?.key() ?? "");
    const problem = contextUseProblem(use);
    if (problem) out.push({ node: use.node, message: problem });
  }
  for (const use of findAppUses(program)) {
    covered.add(use.node.key());
    const problem = appUseProblem(use);
    if (problem) out.push({ node: use.node, message: problem });
  }
  for (const middleware of findMiddleware(program)) {
    const problem = middlewareProblem(middleware);
    if (problem) out.push({ node: middleware.node, message: problem });
  }
  // Removed members on something the model couldn't tie to a handler's context or an app.
  const importsHono = program.children().some((s) => s.is("import_statement") && /^hono(\/|$)/.test(unquote(s.field("source")?.text() ?? "")));
  if (importsHono) {
    for (const member of program.findAll({ rule: { kind: "member_expression" } })) {
      const name = member.field("property")?.text() ?? "";
      const reqCookie = name === "cookie" && member.field("object")?.field("property")?.text() === "req";
      if ((!UNLINKED.has(name) && !reqCookie) || covered.has(member.key())) continue;
      out.push({ node: member, message: `${where(member)}: ${member.text()} looks like a Hono 3 API that 4 removed, on something not known to be a Hono context or app; check it by hand` });
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The rewrites in `root`'s file a person should check, each naming the file and line. */
export function findRewriteWarnings(root: SgNode): { node: SgNode; message: string }[] {
  const out: { node: SgNode; message: string }[] = [];
  for (const middleware of findMiddleware(root.getRoot().root())) {
    const message = middlewareWarning(middleware);
    if (message) out.push({ node: middleware.node, message });
  }
  return out;
}

/**
 * Every change the helpers make in `root`'s file, skipping what
 * `findUpgradeProblems` reports. Helpers that import a name share one import
 * edit per file, so it appears once here.
 */
export function migrateFile(root: SgNode): Change[] {
  const program = root.getRoot().root();
  return unique([
    ...migrateImports(program),
    ...findContextUses(program).filter((u) => !contextUseProblem(u)).flatMap(migrateContextUse),
    ...findAppUses(program).filter((u) => !appUseProblem(u)).flatMap(migrateAppUse),
    ...findMiddleware(program).filter((m) => !middlewareProblem(m)).flatMap(migrateMiddleware),
    ...findAdapters(program).flatMap(migrateAdapter),
  ]);
}

/** `changes` with each edit once: helpers return the same import edit for every name they add to a file. */
export function unique(changes: Change[]): Change[] {
  return [...new Set(changes)];
}
