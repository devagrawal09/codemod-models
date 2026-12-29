// The pages router's API routes (pages/api/**) of an app, as plain facts: where each one is, the
// URL it serves, and what its file declares: its default export, its `config` and the Next.js APIs
// it uses that only Next.js's server runs (preview and draft mode, res.revalidate(), the HTTP
// server behind the socket). A codemod that moves the routes elsewhere decides from these.
import { parse, type SgNode } from "codemod/ast-grep";
import { files } from "codemod/files";

import { inApp, type AppRouterApp } from "./app-router.ts";
import type { Segment } from "./paths.ts";
import { findRouteHandlers, findRoutes } from "./read.ts";

/** One pages API route, read from its file. */
export interface PagesApiRoute {
  /** Relative to the target: `pages/api/users/[id].ts`. */
  file: string;
  /** The Next.js URL: `/api/users/[id]`. */
  path: string;
  segments: Segment[];
  /**
   * The default export: `function` (a function we can see), `callable` (a call such as
   * `withAuth(handler)`, a re-export or a binding we can't see into), `other` (a value that isn't
   * a function) or `none`.
   */
  handler: "function" | "callable" | "other" | "none";
  /** `export const config`: absent, a literal (its value), or an expression that isn't one. */
  config: { kind: "none" } | { kind: "literal"; value: unknown; line: number } | { kind: "dynamic"; line: number };
  /** Uses of APIs only Next.js's server runs, each with its line: `res.revalidate`, `req.preview`, `res.socket.server`. */
  nextServerOnly: { api: string; line: number }[];
}

/** The app's pages API routes (under `pages/api` or `src/pages/api`), sorted by file: `api/x.ts` before `api/x/index.ts`, as Next.js lists them. */
export function getPagesApiRoutes(app: Pick<AppRouterApp, "dir">): PagesApiRoute[] {
  return findRoutes(inApp(app, "package.json"), { checkVersion: false, kinds: ["api"] })
    .filter((route) => route.app === app.dir && route.router === "pages" && route.kind === "api")
    .sort((a, b) => a.file.localeCompare(b.file))
    .map((route): PagesApiRoute => {
      const root = parse({ text: files.read(route.file), path: route.file, language: "tsx" }).root();
      const handler = findRouteHandlers(root, { checkVersion: false })[0];
      return {
        file: route.file,
        path: route.path,
        segments: route.segments,
        handler: !handler ? "none" : handler.node ? "function" : kindOfValue(root, handler.exportNode),
        config: configOf(root),
        nextServerOnly: nextServerOnlyUses(root, handler?.node ?? null),
      };
    });
}

const FUNCTIONS = ["function_declaration", "function_expression", "arrow_function", "generator_function_declaration"];
// What res gets from Next.js's resolver that only works with Next.js's preview cookies and ISR cache.
const RES_ONLY = ["revalidate", "setPreviewData", "clearPreviewData", "setDraftMode"];
const REQ_ONLY = ["preview", "previewData", "draftMode"];

const line = (node: SgNode) => node.range().start.line + 1;

/** A default export we can't see as a function: callable (a call, a re-export, a binding to one) or not. */
function kindOfValue(root: SgNode, exportNode: SgNode): PagesApiRoute["handler"] {
  if (exportNode.field("source")) return "callable";
  let value = exportNode.field("declaration") ?? exportNode.field("value");
  if (!value) {
    // `export { handler as default }`
    const spec = exportNode.findAll({ rule: { kind: "export_specifier" } }).find((s) => (s.field("alias") ?? s.field("name"))?.text() === "default");
    value = spec?.field("name") ?? null;
  }
  for (let depth = 0; value?.kind() === "identifier" && depth < 5; depth++) {
    const name = value.text();
    const declarator = root.findAll({ rule: { kind: "variable_declarator" } }).find((d) => d.field("name")?.text() === name);
    // An import or a function declared some other way: callable as far as we can tell.
    if (!declarator) return "callable";
    value = declarator.field("value");
  }
  if (!value) return "callable";
  while (["as_expression", "satisfies_expression", "parenthesized_expression", "non_null_expression"].includes(String(value.kind()))) {
    const inner: SgNode | undefined = value.children().find((c) => c.isNamed());
    if (!inner) break;
    value = inner;
  }
  const kind = String(value.kind());
  if (FUNCTIONS.includes(kind) || ["call_expression", "await_expression", "member_expression", "identifier", "new_expression"].includes(kind)) return "callable";
  return "other";
}

/** `export const config = ...`, or `const config = ...` exported by name. */
function configOf(root: SgNode): PagesApiRoute["config"] {
  let star: SgNode | undefined;
  for (const statement of root.children()) {
    if (statement.kind() !== "export_statement") continue;
    if (statement.field("source")) {
      if (statement.findAll({ rule: { kind: "export_specifier" } }).some(spec => (spec.field("alias") ?? spec.field("name"))?.text() === "config")) {
        return { kind: "dynamic", line: line(statement) };
      }
      if (statement.children().some(c => c.kind() === "*")) star = statement;
      continue;
    }
    const decl = statement.field("declaration");
    let value: SgNode | null | undefined;
    if (decl?.kind() === "lexical_declaration" || decl?.kind() === "variable_declaration") {
      const declarator = decl.findAll({ rule: { kind: "variable_declarator" } }).find((d) => d.field("name")?.text() === "config");
      if (!declarator) continue;
      value = declarator.field("value");
    } else if (!decl) {
      const spec = statement.findAll({ rule: { kind: "export_specifier" } }).find((s) => (s.field("alias") ?? s.field("name"))?.text() === "config");
      if (!spec) continue;
      const local = spec.field("name")!.text();
      value = root.findAll({ rule: { kind: "variable_declarator" } }).find((d) => d.field("name")?.text() === local)?.field("value");
    } else continue;
    if (!value) return { kind: "dynamic", line: line(statement) };
    const literal = literalValue(value);
    return literal === undefined ? { kind: "dynamic", line: line(statement) } : { kind: "literal", value: literal, line: line(statement) };
  }
  return star ? { kind: "dynamic", line: line(star) } : { kind: "none" };
}

/** A literal's value (strings, numbers, booleans, null, arrays and objects of them); undefined for anything else. */
function literalValue(node: SgNode | null | undefined): unknown {
  if (!node) return undefined;
  switch (node.kind()) {
    case "string":
      return node.text().slice(1, -1);
    case "template_string":
      return node.children().some((c) => c.kind() === "template_substitution") ? undefined : node.text().slice(1, -1);
    case "number":
      return Number(node.text().replace(/_/g, ""));
    case "true":
      return true;
    case "false":
      return false;
    case "null":
      return null;
    case "array": {
      const items = node.children().filter((c) => c.isNamed() && c.kind() !== "comment").map(literalValue);
      return items.some((v) => v === undefined) ? undefined : items;
    }
    case "object": {
      const out: Record<string, unknown> = {};
      for (const pair of node.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
        if (pair.kind() !== "pair") return undefined;
        const key = pair.field("key")!;
        const value = literalValue(pair.field("value"));
        if (value === undefined || !["property_identifier", "identifier", "string", "number"].includes(String(key.kind()))) return undefined;
        out[key.kind() === "string" ? key.text().slice(1, -1) : key.text()] = value;
      }
      return out;
    }
    case "as_expression":
    case "satisfies_expression":
    case "parenthesized_expression":
      return literalValue(node.children().find((c) => c.isNamed()));
  }
  return undefined;
}

/** The parameter names a handler gives req and res, when it is a function we can see. */
function paramNames(fn: SgNode | null): [string | null, string | null] {
  const params = fn?.field("parameters") ?? fn?.field("parameter");
  if (!params) return [null, null];
  if (params.kind() === "identifier") return [params.text(), null];
  const names = params
    .children()
    .filter((c) => c.isNamed() && c.kind() !== "comment")
    .map((p) => {
      const pattern = p.field("pattern") ?? p;
      return pattern.kind() === "identifier" ? pattern.text() : null;
    });
  return [names[0] ?? null, names[1] ?? null];
}

/** Uses of APIs only Next.js's server runs: res.revalidate(), preview and draft mode, the raw HTTP server behind the socket. */
function nextServerOnlyUses(root: SgNode, fn: SgNode | null): PagesApiRoute["nextServerOnly"] {
  const [req, res] = paramNames(fn);
  const out: PagesApiRoute["nextServerOnly"] = [];
  for (const member of root.findAll({ rule: { kind: "member_expression" } })) {
    const property = member.field("property")?.text() ?? "";
    const object = member.field("object");
    const objectText = object?.text() ?? "";
    if (RES_ONLY.includes(property) && (res ? objectText === res : true) && member.parent()?.kind() === "call_expression") {
      out.push({ api: `res.${property}`, line: line(member) });
    } else if (REQ_ONLY.includes(property) && req && objectText === req) {
      out.push({ api: `req.${property}`, line: line(member) });
    } else if (property === "server" && object?.kind() === "member_expression" && object.field("property")?.text() === "socket") {
      const owner = object.field("object")?.text();
      out.push({ api: owner === req ? "req.socket.server" : "res.socket.server", line: line(member) });
    }
  }
  return out;
}
