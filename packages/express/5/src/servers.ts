import type { SgNode } from "codemod/ast-grep";
import { args, unwrap } from "./bindings.ts";
import { appNodeOf } from "./app.ts";

/** Where an app is served: `app.listen(...)`, or passed to Node's `http.createServer(app)` / `https.createServer(options, app)`. */
export interface Server {
  node: SgNode;
  kind: "listen" | "createServer";
  appNode: SgNode;
  /** `listen()`'s port (or path) argument, or null. */
  portNode: SgNode | null;
}

/** `listen()` calls on apps, and `createServer()` calls given an app. */
export function findServers(node: SgNode): Server[] {
  const out: Server[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression", has: { field: "function", kind: "member_expression" } } })) {
    const callee = call.field("function")!;
    const method = callee.field("property")?.text();
    if (method === "listen") {
      const app = appNodeOf(callee.field("object"));
      if (app) out.push({ node: call, kind: "listen", appNode: app, portNode: args(call)[0] ?? null });
    } else if (method === "createServer") {
      for (const arg of args(call)) {
        const app = appNodeOf(unwrap(arg));
        if (app) out.push({ node: call, kind: "createServer", appNode: app, portNode: null });
      }
    }
  }
  return out;
}
