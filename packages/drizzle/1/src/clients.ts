import type { SgNode } from "codemod/ast-grep";
import { apiOf, args } from "./bindings.ts";
import { assignment, propertyValue, unwrap } from "./syntax.ts";

/** A `drizzle(...)` call that makes a database client. */
export interface Client {
  node: SgNode;
  /** The driver entry point it comes from: `drizzle-orm/postgres-js`, `drizzle-orm/node-postgres`. */
  module: string;
  /** `drizzle(url)` or `drizzle(url, config)`: "url"; `drizzle({ client | connection, ... })`: "config"; `drizzle.mock(config)`: "mock". */
  form: "url" | "config" | "mock";
  /** The driver client (`postgres(url)`, a `Pool`), when given. */
  clientNode: SgNode | null;
  /** The connection: `drizzle(url)`'s argument, or a `connection: ...` value. */
  connectionNode: SgNode | null;
  /** The config object, or null. */
  configNode: SgNode | null;
  /** `relations: ...` (a `defineRelations(...)` result), which enables `db.query`. */
  relationsNode: SgNode | null;
  /** `schema: ...`: drivers that still take it serve the old relational queries at `db._query`. */
  schemaNode: SgNode | null;
  /** The const it is assigned to, or null. */
  name: string | null;
  nameNode: SgNode | null;
}

function readClient(call: SgNode, module: string, mock: boolean): Client {
  const list = args(call);
  let form: Client["form"] = mock ? "mock" : "url";
  let clientNode: SgNode | null = null;
  let connectionNode: SgNode | null = null;
  let configNode: SgNode | null = null;
  const first = list[0] ? unwrap(list[0]) : null;
  if (mock) {
    configNode = first?.is("object") ? first : null;
  } else if (first?.is("object") && list.length === 1) {
    form = "config";
    configNode = first;
    clientNode = propertyValue(first, "client");
    connectionNode = propertyValue(first, "connection");
  } else if (first) {
    connectionNode = list[0]!;
    const second = list[1] ? unwrap(list[1]) : null;
    configNode = second?.is("object") ? second : null;
  }
  const { nameNode } = assignment(call);
  return {
    node: call,
    module,
    form,
    clientNode,
    connectionNode,
    configNode,
    relationsNode: propertyValue(configNode, "relations"),
    schemaNode: propertyValue(configNode, "schema"),
    name: nameNode?.text() ?? null,
    nameNode,
  };
}

/** Every `drizzle(...)` (and `drizzle.mock(...)`) call from a driver entry point in `node`'s subtree. */
export function findClients(node: SgNode): Client[] {
  const out: Client[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    const direct = apiOf(callee);
    if (direct?.name === "drizzle" && direct.module.startsWith("drizzle-orm/")) {
      out.push(readClient(call, direct.module, false));
      continue;
    }
    if (callee.is("member_expression") && callee.field("property")?.text() === "mock") {
      const base = apiOf(callee.field("object"));
      if (base?.name === "drizzle" && base.module.startsWith("drizzle-orm/")) out.push(readClient(call, base.module, true));
    }
  }
  return out;
}
