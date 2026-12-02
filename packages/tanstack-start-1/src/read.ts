import type { SgNode } from "codemod/ast-grep";
import { findRouteDefinitions, routeOptionOf } from "@codemod-models/tanstack-router-1";
import { chainOf, declaratorOf, firstArgument, outermostOfChain, propertiesOf, propertyOf, propertyValue, startApiOf, stringValue, type ChainLink } from "./bindings.ts";
import type { StartApis } from "./project.ts";

const VALIDATOR_METHODS = ["validator", "inputValidator"] as const;
type ValidatorMethod = (typeof VALIDATOR_METHODS)[number];

/** The name a chain is declared as: `const getPosts = createServerFn()...`. */
function declaredName(node: SgNode): SgNode | null {
  let parent = node.parent();
  while (parent && (parent.kind() === "parenthesized_expression" || parent.kind() === "as_expression" || parent.kind() === "satisfies_expression")) parent = parent.parent();
  if (parent?.kind() !== "variable_declarator") return null;
  const name = parent.field("name");
  return name?.kind() === "identifier" ? name : null;
}

function link(chain: ChainLink[], ...names: string[]): ChainLink | undefined {
  for (let i = chain.length - 1; i > 0; i--) if (names.includes(chain[i]!.name)) return chain[i];
  return undefined;
}

/** The validator link of a builder chain: its argument, its method name and the name node to rename. */
function validatorOf(chain: ChainLink[]) {
  const found = link(chain, ...VALIDATOR_METHODS);
  return {
    validatorNode: found ? firstArgument(found.call) : null,
    validatorMethod: (found?.name ?? null) as ValidatorMethod | null,
    validatorNameNode: found?.callee.field("property") ?? null,
  };
}

/** Each starting call of a Start builder (`createServerFn(...)`) inside `node`, by the API it is. */
function builderStarts(node: SgNode, apis: readonly string[]): { call: SgNode; api: string }[] {
  const out: { call: SgNode; api: string }[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee || (callee.kind() !== "identifier" && callee.kind() !== "member_expression")) continue;
    const api = startApiOf(callee);
    if (api && apis.includes(api)) out.push({ call, api });
  }
  return out;
}

export interface ServerFn {
  /** The whole builder chain, `createServerFn(...)...handler(fn)`. */
  node: SgNode;
  /** The name it is declared as, or null. */
  name: string | null;
  nameNode: SgNode | null;
  /** `GET` unless the options say `POST`; null when the method isn't a literal. */
  method: string | null;
  methodNode: SgNode | null;
  optionsNode: SgNode | null;
  validatorNode: SgNode | null;
  /** Which builder method takes the validator here: `validator` or `inputValidator`. */
  validatorMethod: ValidatorMethod | null;
  /** The `validator`/`inputValidator` name in the chain, for renaming. */
  validatorNameNode: SgNode | null;
  middlewaresNode: SgNode | null;
  handlerNode: SgNode | null;
}

function serverFnFrom(start: SgNode): ServerFn {
  const outer = outermostOfChain(start);
  const chain = chainOf(outer);
  const options = firstArgument(start);
  const methodNode = propertyValue(propertyOf(options, "method"));
  const nameNode = declaredName(outer);
  const middleware = link(chain, "middleware");
  const handler = link(chain, "handler");
  return {
    node: outer,
    name: nameNode?.text() ?? null,
    nameNode,
    method: methodNode ? stringValue(methodNode) : "GET",
    methodNode,
    optionsNode: options,
    ...validatorOf(chain),
    middlewaresNode: middleware ? firstArgument(middleware.call) : null,
    handlerNode: handler ? firstArgument(handler.call) : null,
  };
}

/** Every server function inside `node`: `createServerFn()` chains, through Start's import binding. */
export function findServerFns(node: SgNode): ServerFn[] {
  return builderStarts(node, ["createServerFn"]).map(({ call }) => serverFnFrom(call));
}

/** The server function an identifier names (across files), or a chain node is, or null. */
export function serverFnOf(node: SgNode): ServerFn | null {
  const init = node.kind() === "identifier" ? declaratorOf(node)?.field("value") : node;
  if (!init) return null;
  const start = init.kind() === "call_expression" ? chainOf(init)[0] : undefined;
  if (!start || startApiOf(start.callee) !== "createServerFn") return null;
  return serverFnFrom(start.call);
}

export interface ServerFnCall {
  node: SgNode;
  /** `call`: `getPosts({ data })`, directly or through `useServerFn()`'s result. `useServerFn`: the hook call itself. */
  kind: "call" | "useServerFn";
  /** The server function called, where its definition was found. */
  serverFn: ServerFn | null;
  /** The `data` the call sends, or null. */
  dataNode: SgNode | null;
}

/** Calls of server functions inside `node`, resolved to their definitions through the symbol table. */
export function findServerFnCalls(node: SgNode): ServerFnCall[] {
  const out: ServerFnCall[] = [];
  for (const call of node.findAll({ rule: { kind: "call_expression" } })) {
    const callee = call.field("function");
    if (!callee) continue;
    if (startApiOf(callee) === "useServerFn") {
      const arg = firstArgument(call);
      out.push({ node: call, kind: "useServerFn", serverFn: arg ? serverFnOf(arg) : null, dataNode: null });
      continue;
    }
    if (callee.kind() !== "identifier") continue;
    let fn = serverFnOf(callee);
    if (!fn) {
      // `const run = useServerFn(getPosts); run({ data })`
      const init = declaratorOf(callee)?.field("value");
      const hook = init?.kind() === "call_expression" ? init : null;
      const arg = hook && startApiOf(hook.field("function")) === "useServerFn" ? firstArgument(hook) : null;
      fn = arg ? serverFnOf(arg) : null;
    }
    if (!fn) continue;
    out.push({ node: call, kind: "call", serverFn: fn, dataNode: propertyValue(propertyOf(firstArgument(call), "data")) });
  }
  return out;
}

export interface Middleware {
  node: SgNode;
  name: string | null;
  nameNode: SgNode | null;
  /** As written, or the version's default when the options leave it out. */
  type: "function" | "request";
  typeNode: SgNode | null;
  optionsNode: SgNode | null;
  validatorNode: SgNode | null;
  validatorMethod: ValidatorMethod | null;
  validatorNameNode: SgNode | null;
  middlewaresNode: SgNode | null;
  serverNode: SgNode | null;
  clientNode: SgNode | null;
}

/** Every `createMiddleware()` chain inside `node`. */
export function findMiddlewares(node: SgNode, apis: Pick<StartApis, "middlewareDefault">): Middleware[] {
  return builderStarts(node, ["createMiddleware"]).map(({ call }) => {
    const outer = outermostOfChain(call);
    const chain = chainOf(outer);
    const options = firstArgument(call);
    const typeNode = propertyValue(propertyOf(options, "type"));
    const written = stringValue(typeNode);
    const nameNode = declaredName(outer);
    const arg = (...names: string[]) => {
      const found = link(chain, ...names);
      return found ? firstArgument(found.call) : null;
    };
    return {
      node: outer,
      name: nameNode?.text() ?? null,
      nameNode,
      type: written === "function" || written === "request" ? written : apis.middlewareDefault,
      typeNode,
      optionsNode: options,
      ...validatorOf(chain),
      middlewaresNode: arg("middleware"),
      serverNode: arg("server"),
      clientNode: arg("client"),
    };
  });
}

export interface EnvironmentFn {
  node: SgNode;
  /** `isomorphic`: `createIsomorphicFn().server(a).client(b)`. `server-only`/`client-only`: `createServerOnlyFn(fn)`, or `serverOnly(fn)` before 1.132. */
  kind: "isomorphic" | "server-only" | "client-only";
  /** The Start export used. */
  api: string;
  serverNode: SgNode | null;
  clientNode: SgNode | null;
}

/** Functions that run on one side only, or differently on each side. */
export function findEnvironmentFns(node: SgNode): EnvironmentFn[] {
  const starts = builderStarts(node, ["createIsomorphicFn", "createServerOnlyFn", "createClientOnlyFn", "serverOnly", "clientOnly"]);
  return starts.map(({ call, api }) => {
    if (api === "createIsomorphicFn") {
      const outer = outermostOfChain(call);
      const chain = chainOf(outer);
      const arg = (name: string) => {
        const found = link(chain, name);
        return found ? firstArgument(found.call) : null;
      };
      return { node: outer, kind: "isomorphic", api, serverNode: arg("server"), clientNode: arg("client") };
    }
    const server = api === "createServerOnlyFn" || api === "serverOnly";
    return { node: call, kind: server ? "server-only" : "client-only", api, serverNode: server ? firstArgument(call) : null, clientNode: server ? null : firstArgument(call) };
  });
}

export interface ServerRouteMethod {
  method: string;
  /** The property in the handlers object. */
  node: SgNode;
  handlerNode: SgNode;
}

export interface ServerRoute {
  /** The route's call: `createFileRoute(...)({...})`, the `createServerFileRoute()` chain or `createAPIFileRoute()(...)`. */
  node: SgNode;
  /**
   * - `handlers`: `createFileRoute(id)({ server: { handlers } })` (1.132 on).
   * - `server-file-route`: `createServerFileRoute(id).methods(...)` (1.121 to 1.131).
   * - `api-file-route`: `createAPIFileRoute(id)({...})` (vinxi era).
   */
  kind: "handlers" | "server-file-route" | "api-file-route";
  id: string | null;
  idNode: SgNode | null;
  /** The statement that declares it (`export const ServerRoute = ...`), when it is one. */
  declarationNode: SgNode | null;
  /** The handlers: an object of methods, or a function that builds one. */
  handlersNode: SgNode | null;
  /** The methods when `handlersNode` is an object; empty when it is a function. */
  methods: ServerRouteMethod[];
  middlewaresNode: SgNode | null;
}

function methodsOf(handlers: SgNode | null): ServerRouteMethod[] {
  return propertiesOf(handlers).map((p) => ({ method: p.key, node: p.node, handlerNode: p.value }));
}

function declarationOf(node: SgNode): SgNode | null {
  let parent = node.parent();
  if (parent?.kind() !== "variable_declarator") return null;
  parent = parent.parent();
  if (parent?.kind() !== "lexical_declaration" && parent?.kind() !== "variable_declaration") return null;
  return parent.parent()?.kind() === "export_statement" ? parent.parent()! : parent;
}

/** Server routes inside `node`, in each of the shapes Start 1.x has used. */
export function findServerRoutes(node: SgNode): ServerRoute[] {
  const out: ServerRoute[] = [];
  for (const def of findRouteDefinitions(node)) {
    if (def.kind !== "file") continue;
    const server = routeOptionOf(def, "server");
    const handlers = propertyValue(propertyOf(server, "handlers"));
    if (!server || !handlers) continue;
    out.push({
      node: def.node, kind: "handlers", id: def.id, idNode: def.idNode, declarationNode: declarationOf(def.node),
      handlersNode: handlers, methods: methodsOf(handlers), middlewaresNode: propertyValue(propertyOf(server, "middleware")),
    });
  }
  for (const { call, api } of builderStarts(node, ["createServerFileRoute", "createAPIFileRoute"])) {
    const idNode = firstArgument(call);
    if (api === "createServerFileRoute") {
      const outer = outermostOfChain(call);
      const chain = chainOf(outer);
      const methods = link(chain, "methods");
      const middleware = link(chain, "middleware");
      const handlers = methods ? firstArgument(methods.call) : null;
      out.push({
        node: outer, kind: "server-file-route", id: stringValue(idNode), idNode, declarationNode: declarationOf(outer),
        handlersNode: handlers, methods: methodsOf(handlers), middlewaresNode: middleware ? firstArgument(middleware.call) : null,
      });
    } else {
      const outer = call.parent()?.kind() === "call_expression" && call.parent()!.field("function")?.equals(call) ? call.parent()! : call;
      const handlers = outer === call ? null : firstArgument(outer);
      out.push({
        node: outer, kind: "api-file-route", id: stringValue(idNode), idNode, declarationNode: declarationOf(outer),
        handlersNode: handlers, methods: methodsOf(handlers), middlewaresNode: null,
      });
    }
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}
