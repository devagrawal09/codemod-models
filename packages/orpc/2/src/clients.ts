import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";
import { apiOf } from "./bindings.ts";
import { routerObjectOf } from "./routers.ts";
import { argumentsOf, constValueOf, declaratorOf, isName, languageOf, propertiesOf, stringValue, unwrap } from "./syntax.ts";

/** Client factories of oRPC 2 and what each takes first (`createTanstackQueryUtils` is `createRouterUtils`'s alias). */
export const CLIENT_FACTORIES = {
  createORPCClient: "link",
  createRouterClient: "router",
  createSafeClient: "client",
  createRouterUtils: "client",
  createTanstackQueryUtils: "client",
} as const;
export type ClientApi = keyof typeof CLIENT_FACTORIES;

/** Methods on a query utils path (`orpc.planet.find.queryOptions(...)`). */
export const UTILS_METHODS: ReadonlySet<string> = new Set([
  "call", "queryOptions", "infiniteOptions", "mutationOptions", "streamedOptions", "liveOptions",
  "key", "queryKey", "infiniteKey", "mutationKey", "streamedKey", "liveKey",
]);

/** A client: a call to one of `CLIENT_FACTORIES`. */
export interface Client {
  node: SgNode;
  api: ClientApi;
  /** `client` for safe clients and query utils, `router` for server-side clients, `link` for the rest. */
  takes: "link" | "router" | "client";
  /** The const holding it, if any. */
  nameNode: SgNode | null;
  /** The first argument (link, router or client). */
  argNode: SgNode | null;
  optionsNode: SgNode | null;
  /** Whether calling a path calls the procedure (router and safe clients) rather than offering utils. */
  utils: boolean;
}

/** Every client in `node`'s subtree. */
export function findClients(node: SgNode): Client[] {
  const out: Client[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const record = clientAt(call);
    if (record) out.push(record);
  }
  return out;
}

/** The client a factory call is, or null. */
export function clientAt(expr: SgNode): Client | null {
  const call = unwrap(expr);
  if (call.kind() !== "call_expression") return null;
  const api = apiOf(call.field("function"));
  if (!api || !(api.name in CLIENT_FACTORIES)) return null;
  const name = api.name as ClientApi;
  const args = argumentsOf(call);
  const parent = call.parent();
  return {
    node: call,
    api: name,
    takes: CLIENT_FACTORIES[name],
    nameNode: parent?.kind() === "variable_declarator" ? parent.field("name") : null,
    argNode: args[0] ?? null,
    optionsNode: args[1] ?? null,
    utils: name !== "createORPCClient" && name !== "createRouterClient" && name !== "createSafeClient",
  };
}

/** The client an expression names: a factory call, or a const holding one (any file). */
export function clientOf(expr: SgNode | null | undefined, depth = 0): Client | null {
  if (!expr || depth > 8) return null;
  const node = unwrap(expr);
  if (node.kind() === "call_expression") return clientAt(node);
  if (isName(node)) return clientOf(constValueOf(node), depth + 1);
  return null;
}

/**
 * The router a client calls: the router a server-side client wraps, or the
 * router named by the client's type (`const client: RouterClient<typeof router>`,
 * through type aliases such as `type AppRouter = typeof router`).
 */
export function routerOfClient(client: Client, depth = 0): SgNode | null {
  if (depth > 8) return null;
  if (client.takes === "router") return routerObjectOf(client.argNode);
  if (client.takes === "client") {
    const inner = clientOf(client.argNode, depth + 1);
    return inner ? routerOfClient(inner, depth + 1) : null;
  }
  const declarator = client.nameNode?.parent();
  const annotation = declarator?.field("type") ?? null;
  const typeArgs = client.node.field("type_arguments");
  for (const type of [annotation, typeArgs]) {
    const router = type ? routerOfType(type, 0) : null;
    if (router) return router;
  }
  return null;
}

/** The router a type names: `typeof x`, `RouterClient<T>` and type aliases, followed across files. */
function routerOfType(type: SgNode, depth: number): SgNode | null {
  if (depth > 8) return null;
  const query = type.kind() === "type_query" ? type : type.find({ rule: { kind: "type_query" } });
  if (query) {
    const target = query.children().find((c) => c.isNamed());
    if (!target) return null;
    return routerObjectOf(target) ?? routerObjectOf(importedName(target));
  }
  for (const id of [type, ...type.findAll({ rule: { kind: "type_identifier" } })]) {
    if (id.kind() !== "type_identifier" || apiOf(id)) continue;
    const alias = typeAliasOf(id);
    const value = alias?.field("value");
    const router = value ? routerOfType(value, depth + 1) : null;
    if (router) return router;
  }
  return null;
}

/** The name in the import that binds `id` in its file (`definition` doesn't follow names inside `typeof` across files). */
function importedName(id: SgNode): SgNode | null {
  const spec = id.getRoot().root().findAll({ rule: { kind: "import_specifier" } }).find((s) => (s.field("alias") ?? s.field("name"))?.text() === id.text());
  return spec?.field("name") ?? null;
}

/** The `type X = ...` a type name means, in this file or the one it is imported from. */
function typeAliasOf(id: SgNode): SgNode | null {
  const local = id.getRoot().root().find({ rule: { kind: "type_alias_declaration", has: { field: "name", regex: `^${id.text()}$` } } });
  if (local) return local;
  const name = importedName(id);
  if (!name) return null;
  const def = declaratorOf(name) ?? definitionNode(name);
  return def ? [def, ...def.ancestors()].find((n) => n.kind() === "type_alias_declaration") ?? null : null;
}

function definitionNode(name: SgNode): SgNode | null {
  try {
    return symbols(languageOf(name.getRoot().filename())).definition.get(name)?.[0]?.node ?? null;
  } catch {
    return null;
  }
}

/** A use of a client path: `client.planet.find(input)`, `orpc.planet.find.queryOptions({ input })`, or the path passed on unused. */
export interface ClientCall {
  /** The call, or the member expression when the path isn't called. */
  node: SgNode;
  /** The client the path starts from. */
  client: Client;
  /** Router keys (`["planet", "find"]`). */
  path: string[];
  /** The member expressions naming each key, in order (for renames). */
  keyNodes: SgNode[];
  /** `call` when the path itself is called; a utils method (`queryOptions`, `key`, …); null when the path isn't called. */
  method: string | null;
  /** The first argument of the call. */
  argNode: SgNode | null;
  /** The input: the argument of a direct call, or `input` in a utils call's options. */
  inputNode: SgNode | null;
}

/** Every use of a client path in `node`'s subtree, for clients defined in any file. */
export function findClientCalls(node: SgNode): ClientCall[] {
  const out: ClientCall[] = [];
  const seen = new Set<string>();
  for (const id of node.findAll({ rule: { kind: "identifier" } })) {
    const member = id.parent();
    if (member?.kind() !== "member_expression" || !member.field("object")?.equals(id)) continue;
    const client = clientOf(id);
    if (!client) continue;
    const call = clientCallFrom(member, client);
    if (call && !seen.has(call.node.key())) {
      seen.add(call.node.key());
      out.push(call);
    }
  }
  return out;
}

/** The client call a member chain off a client starts. */
export function clientCallFrom(firstMember: SgNode, client: Client): ClientCall | null {
  const path: string[] = [];
  const keyNodes: SgNode[] = [];
  let current = firstMember;
  for (;;) {
    const property = current.field("property");
    if (!property) return null;
    const name = property.text();
    const parent = current.parent();
    if (client.utils && UTILS_METHODS.has(name) && parent?.kind() === "call_expression" && parent.field("function")?.equals(current)) {
      return callRecord(parent, client, path, keyNodes, name);
    }
    path.push(name);
    keyNodes.push(property);
    if (parent?.kind() === "member_expression" && parent.field("object")?.equals(current)) {
      current = parent;
      continue;
    }
    if (parent?.kind() === "call_expression" && parent.field("function")?.equals(current)) {
      return callRecord(parent, client, path, keyNodes, client.utils ? null : "call");
    }
    return { node: current, client, path, keyNodes, method: null, argNode: null, inputNode: null };
  }
}

function callRecord(call: SgNode, client: Client, path: string[], keyNodes: SgNode[], method: string | null): ClientCall | null {
  if (!path.length) return null;
  if (method === null) return { node: call, client, path, keyNodes, method: null, argNode: argumentsOf(call)[0] ?? null, inputNode: null };
  const arg = argumentsOf(call)[0] ?? null;
  const input = method === "call" ? arg : (propertiesOf(arg ? unwrap(arg) : null).find((p) => p.key === "input")?.value ?? null);
  return { node: call, client, path, keyNodes, method, argNode: arg, inputNode: input };
}

/** A link: `new RPCLink(options)` (fetch, websocket or message port) or `new OpenAPILink(contract, options)`. */
export interface Link {
  node: SgNode;
  api: "RPCLink" | "OpenAPILink";
  module: string;
  optionsNode: SgNode | null;
  /** The `origin` option (`http://host`), and its text when it is a plain string. */
  originNode: SgNode | null;
  origin: string | null;
  /** The `url` option (the path, `/rpc`), and its text when it is a plain string. */
  urlNode: SgNode | null;
  url: string | null;
  /** The plugin instances in `plugins: [...]`. */
  pluginNodes: SgNode[];
}

export function findLinks(node: SgNode): Link[] {
  const out: Link[] = [];
  for (const expr of node.findAll({ rule: { kind: "new_expression" } })) {
    const api = apiOf(expr.field("constructor"));
    if (!api || (api.name !== "RPCLink" && api.name !== "OpenAPILink")) continue;
    const args = argumentsOf(expr);
    const options = api.name === "OpenAPILink" ? args[1] : args[0];
    const object = options ? unwrap(options) : null;
    const props = propertiesOf(object);
    const url = props.find((p) => p.key === "url")?.value ?? null;
    const origin = props.find((p) => p.key === "origin")?.value ?? null;
    out.push({
      node: expr,
      api: api.name,
      module: api.module,
      optionsNode: object,
      originNode: origin,
      origin: stringValue(origin),
      urlNode: url,
      url: stringValue(url),
      pluginNodes: pluginsIn(props.find((p) => p.key === "plugins")?.value ?? null),
    });
  }
  return out;
}

function pluginsIn(array: SgNode | null): SgNode[] {
  const node = array ? unwrap(array) : null;
  return node?.kind() === "array" ? node.children().filter((c) => c.isNamed() && c.kind() !== "comment") : [];
}

/** A server handler: `new RPCHandler(router, options)` or `new OpenAPIHandler(router, options)` from any adapter. */
export interface Handler {
  node: SgNode;
  api: "RPCHandler" | "OpenAPIHandler";
  module: string;
  /** The adapter, from the module (`fetch`, `node`, `fastify`, `ws`, …). */
  adapter: string;
  routerNode: SgNode | null;
  optionsNode: SgNode | null;
  pluginNodes: SgNode[];
  interceptorNodes: SgNode[];
  /** The `errorStatuses` option: the HTTP status of each error code. */
  errorStatusesNode: SgNode | null;
}

export function findHandlers(node: SgNode): Handler[] {
  const out: Handler[] = [];
  for (const expr of node.findAll({ rule: { kind: "new_expression" } })) {
    const api = apiOf(expr.field("constructor"));
    if (!api || (api.name !== "RPCHandler" && api.name !== "OpenAPIHandler")) continue;
    const [router, options] = argumentsOf(expr);
    const object = options ? unwrap(options) : null;
    const props = propertiesOf(object);
    out.push({
      node: expr,
      api: api.name,
      module: api.module,
      adapter: api.module.split("/").slice(2).join("/") || "standard",
      routerNode: router ?? null,
      optionsNode: object,
      pluginNodes: pluginsIn(props.find((p) => p.key === "plugins")?.value ?? null),
      interceptorNodes: pluginsIn(props.find((p) => p.key === "interceptors")?.value ?? null),
      errorStatusesNode: props.find((p) => p.key === "errorStatuses")?.value ?? null,
    });
  }
  return out;
}

/** A plugin: `new XPlugin(options)` for any oRPC export ending in `Plugin`; `*LinkPlugin`s are the client's. */
export interface Plugin {
  node: SgNode;
  api: string;
  module: string;
  optionsNode: SgNode | null;
  /** `link` for client plugins, `handler` for server ones. */
  side: "link" | "handler";
}

export function findPlugins(node: SgNode): Plugin[] {
  const out: Plugin[] = [];
  for (const expr of node.findAll({ rule: { kind: "new_expression" } })) {
    const api = apiOf(expr.field("constructor"));
    if (!api || !api.name.endsWith("Plugin")) continue;
    const side = api.name.endsWith("LinkPlugin") ? "link" : "handler";
    out.push({ node: expr, api: api.name, module: api.module, optionsNode: argumentsOf(expr)[0] ?? null, side });
  }
  return out;
}
