import type { SgNode } from "codemod/ast-grep";
import { apiOf, args } from "./bindings.ts";
import { assignment, propertyValue, stringValue, unwrap } from "./syntax.ts";

/** A `drizzle(...)` call that makes a database client. */
export interface Client {
  node: SgNode;
  /** The driver entry point it comes from: `drizzle-orm/postgres-js`, `drizzle-orm/node-postgres`. */
  module: string;
  /** `drizzle(client, config)` or `drizzle(url, config)`: "positional"; `drizzle({ client, ... })`: "config"; `drizzle.mock(config)`: "mock". */
  form: "positional" | "config" | "mock";
  /** The driver client (`postgres(url)`, a `Pool`), when given. */
  clientNode: SgNode | null;
  /** The connection: a URL string, `process.env.X`, or a `connection: {...}` value. */
  connectionNode: SgNode | null;
  /** The config object, or null. */
  configNode: SgNode | null;
  /** `schema: ...`, which enables `db.query`. */
  schemaNode: SgNode | null;
  /** `casing: "snake_case" | "camelCase"`, when set. */
  casing: string | null;
  casingNode: SgNode | null;
  /** The const it is assigned to, or null. */
  name: string | null;
  nameNode: SgNode | null;
}

function readClient(call: SgNode, module: string, mock: boolean): Client {
  const list = args(call);
  let form: Client["form"] = mock ? "mock" : "positional";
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
    const isUrl = stringValue(first) !== null || first.is("template_string") || /^process\.env\b/.test(first.text());
    if (isUrl) connectionNode = list[0]!;
    else clientNode = list[0]!;
    const second = list[1] ? unwrap(list[1]) : null;
    configNode = second?.is("object") ? second : null;
  }
  const casingNode = propertyValue(configNode, "casing");
  const { nameNode } = assignment(call);
  return {
    node: call,
    module,
    form,
    clientNode,
    connectionNode,
    configNode,
    schemaNode: propertyValue(configNode, "schema"),
    casing: stringValue(casingNode),
    casingNode,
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
