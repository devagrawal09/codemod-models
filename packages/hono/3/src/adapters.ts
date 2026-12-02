import type { SgNode } from "codemod/ast-grep";
import { appNodeOf } from "./app.ts";
import { args, findApiCalls, unwrap } from "./bindings.ts";

/** Where Hono 3's `handle` (and `streamHandle`) come from, by platform. */
export const ADAPTERS = {
  "hono/vercel": "vercel",
  "hono/nextjs": "nextjs",
  "hono/aws-lambda": "aws-lambda",
  "hono/lambda-edge": "lambda-edge",
  "hono/cloudflare-pages": "cloudflare-pages",
  "hono/netlify": "netlify",
} as const;

/** How an app is served. */
export interface Adapter {
  /** The `handle(app)` call, the `export default` statement, or the `app.fetch` member. */
  node: SgNode;
  /** `handle` (a platform adapter), `export` (`export default app`, for Workers, Bun, Deno), or `fetch` (`app.fetch` passed on). */
  kind: "handle" | "export" | "fetch";
  /** The platform for `handle`: `vercel`, `aws-lambda`...; null otherwise. */
  platform: string | null;
  /** The module `handle` comes from, or null. */
  module: string | null;
  appNode: SgNode | null;
  /** The argument that is the app (`app`), or null. */
  appArgNode: SgNode | null;
  /** The sub path `handle(app, "/api")` serves the app under (`hono/nextjs`, `hono/cloudflare-pages`), or null. */
  pathNode: SgNode | null;
}

/** Ways apps are served in `node`'s subtree: platform `handle()` calls, `export default app` and `app.fetch`. */
export function findAdapters(node: SgNode): Adapter[] {
  const out: Adapter[] = [];
  for (const { node: call, api } of findApiCalls(node, ["handle", "streamHandle"])) {
    if (!(api.module in ADAPTERS)) continue;
    const [app = null, path = null] = args(call);
    out.push({ node: call, kind: "handle", platform: ADAPTERS[api.module as keyof typeof ADAPTERS], module: api.module, appNode: appNodeOf(app), appArgNode: app, pathNode: path });
  }
  for (const statement of node.findAll({ rule: { kind: "export_statement", has: { field: "value", kind: "identifier" } } })) {
    const value = statement.field("value")!;
    const app = appNodeOf(value);
    if (app) out.push({ node: statement, kind: "export", platform: null, module: null, appNode: app, appArgNode: value, pathNode: null });
  }
  for (const member of node.findAll({ rule: { kind: "member_expression", has: { field: "property", regex: "^fetch$" } } })) {
    const object = unwrap(member.field("object"));
    const app = appNodeOf(object);
    if (!app) continue;
    const parent = member.parent();
    // `app.fetch(req)` called in place is a request, not serving; passing `app.fetch` on is.
    if (parent?.is("call_expression") && parent.field("function")?.key() === member.key()) continue;
    out.push({ node: member, kind: "fetch", platform: null, module: null, appNode: app, appArgNode: object, pathNode: null });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}
