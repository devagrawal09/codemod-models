import type { SgNode } from "codemod/ast-grep";
import { apiOf, importedNames, isApi } from "./bindings.ts";
import {
  argumentsOf, declaratorOf, firstArgument, propertiesOf, propertyOf, propertyValue, stringValue, unquote, unwrap,
  perFile,
} from "./syntax.ts";

// ---------------------------------------------------------------- records

export interface AuthInstance {
  /** The `betterAuth({ ... })` call. */
  node: SgNode;
  /** Its options object literal; null when the options aren't written inline. */
  optionsNode: SgNode | null;
  /** The `const` it is bound to (`auth` in `const auth = betterAuth(...)`). */
  nameNode: SgNode | null;
  /** The value of `database`. */
  databaseNode: SgNode | null;
  /** `drizzle`, `prisma`, `mongodb` or `memory` for Better Auth's adapters, `other` for anything else (a pool, a dialect), null without `database`. */
  adapter: string | null;
  /** The adapter's `provider` (`pg`, `mysql`, `sqlite`), when it's a string. */
  provider: string | null;
}

export type ClientFramework = "vanilla" | "react" | "vue" | "svelte" | "solid" | "lynx";

export interface AuthClient {
  /** The `createAuthClient({ ... })` call. */
  node: SgNode;
  optionsNode: SgNode | null;
  nameNode: SgNode | null;
  /** The UI library, from the module it's imported from. */
  framework: ClientFramework;
  baseURLNode: SgNode | null;
}

export interface Plugin {
  /** The element of the `plugins` array (`organization({ ... })`). */
  node: SgNode;
  /** The export it calls (`organization`), or the callee's text for a plugin of the app's own. */
  name: string;
  /** The module the plugin comes from (`better-auth/plugins`, `@better-auth/sso`, `./desktop-auth`); null for a plugin defined in the same file. */
  module: string | null;
  /** Whether Better Auth ships it (it comes from a Better Auth module). */
  builtIn: boolean;
  side: "server" | "client";
  /** The `betterAuth(...)` or `createAuthClient(...)` call it belongs to. */
  ownerNode: SgNode;
  /** Its options object literal. */
  optionsNode: SgNode | null;
}

export interface SocialProvider {
  /** The property of `socialProviders`. */
  node: SgNode;
  /** `github`, `google`... */
  provider: string;
  ownerNode: SgNode;
  optionsNode: SgNode | null;
  clientIdNode: SgNode | null;
  clientSecretNode: SgNode | null;
}

export interface ApiCall {
  /** The `auth.api.<endpoint>(...)` call. */
  node: SgNode;
  endpoint: string;
  /** The property naming the endpoint, for renames. */
  endpointNode: SgNode;
  /** The expression the API hangs off (`auth`). */
  authNode: SgNode;
  /** The `betterAuth(...)` call `authNode` resolves to. */
  instanceNode: SgNode;
  argumentNode: SgNode | null;
  headersNode: SgNode | null;
  bodyNode: SgNode | null;
  queryNode: SgNode | null;
  /** `asResponse: true`: the call returns a `Response`. */
  asResponse: boolean;
}

export interface ClientCall {
  /** The call: `authClient.signIn.social(...)`, `signIn.social(...)` after `const { signIn } = authClient`, `authClient.useSession()`. */
  node: SgNode;
  /** The path from the client: `signIn.social`, `organization.setActive`, `useSession`. */
  method: string;
  /** The last segment's property node, for renames; null when the call names a destructured binding (`signOut()`). */
  methodNode: SgNode | null;
  /** The `createAuthClient(...)` call the receiver resolves to. */
  clientNode: SgNode;
  argumentNode: SgNode | null;
  /** A React/Vue/Svelte/Solid hook or store (`useSession`, `useActiveOrganization`). */
  hook: boolean;
}

export interface SessionCall {
  node: SgNode;
  side: "server" | "client";
  /** `getSession`, `useSession`. */
  method: string;
  /** The `headers` passed on the server; null on the client. */
  headersNode: SgNode | null;
  hook: boolean;
}

export interface RequestHook {
  /** The `createAuthMiddleware(...)` call, or the handler when it isn't wrapped. */
  node: SgNode;
  timing: "before" | "after";
  handlerNode: SgNode | null;
  /** The paths the handler checks `ctx.path` against; a `startsWith` check ends in `*`. */
  paths: string[];
  ownerNode: SgNode;
}

export interface DatabaseHook {
  /** The `before` or `after` property. */
  node: SgNode;
  /** `user`, `session`, `account`, `verification` or a plugin's model. */
  model: string;
  operation: string;
  timing: "before" | "after";
  handlerNode: SgNode | null;
  ownerNode: SgNode;
}

export interface Endpoint {
  /** The `createAuthEndpoint(...)` call. */
  node: SgNode;
  path: string | null;
  /** `GET`, `POST`... (an array of methods joins with `,`). */
  method: string | null;
  /** The key it has in an `endpoints` object (`approveDesktop`): the name the API and client use. */
  key: string | null;
  /** The `id` of the plugin object whose `endpoints` hold it. */
  pluginId: string | null;
  handlerNode: SgNode | null;
  /** Whether `use` includes `sessionMiddleware`. */
  requiresSession: boolean;
}

export interface AccessControl {
  /** The `createAccessControl(statement)` call. */
  node: SgNode;
  nameNode: SgNode | null;
  /** The statement object literal (following a `const`). */
  statementNode: SgNode | null;
  /** Resources and their actions, as written (spreads are listed in `extends`). */
  resources: Record<string, string[]>;
  /** Spread statements, as written (`defaultStatements`). */
  extends: string[];
}

export interface Role {
  /** The `ac.newRole({ ... })` call. */
  node: SgNode;
  /** The role's `const` name (`admin`). */
  name: string | null;
  nameNode: SgNode | null;
  /** The `createAccessControl(...)` call `ac` resolves to. */
  accessControlNode: SgNode;
  statementsNode: SgNode | null;
  permissions: Record<string, string[]>;
  /** Spread statements, as written (`adminAc.statements`). */
  extends: string[];
}

export type HandlerFramework = "next-js" | "node" | "svelte-kit" | "solid-start" | "fetch";

export interface Handler {
  /** `toNextJsHandler(auth)`, `toNodeHandler(auth)`, `svelteKitHandler({ auth })`, `toSolidStartHandler(auth)` or `auth.handler`. */
  node: SgNode;
  framework: HandlerFramework;
  authNode: SgNode | null;
  instanceNode: SgNode | null;
}

// ---------------------------------------------------------------- shared

const CLIENT_MODULES: Record<string, ClientFramework> = {
  "better-auth/client": "vanilla",
  "better-auth/react": "react",
  "better-auth/vue": "vue",
  "better-auth/svelte": "svelte",
  "better-auth/solid": "solid",
  "better-auth/lynx": "lynx",
};
const SERVER_MODULES = ["better-auth", "better-auth/minimal"];
const ADAPTERS: Record<string, string> = {
  drizzleAdapter: "drizzle",
  prismaAdapter: "prisma",
  mongodbAdapter: "mongodb",
  memoryAdapter: "memory",
};
const HANDLERS: Record<string, [HandlerFramework, string]> = {
  toNextJsHandler: ["next-js", "better-auth/next-js"],
  toNodeHandler: ["node", "better-auth/node"],
  svelteKitHandler: ["svelte-kit", "better-auth/svelte-kit"],
  toSolidStartHandler: ["solid-start", "better-auth/solid-start"],
};
const GLOBALS = new Set(["console", "Math", "JSON", "Object", "Array", "Promise", "window", "document", "process", "Date", "Number", "String", "Reflect", "Symbol", "globalThis", "this"]);

function calls(node: SgNode): SgNode[] {
  return node.kind() === "call_expression" ? [node, ...node.findAll({ rule: { kind: "call_expression" } })] : node.findAll({ rule: { kind: "call_expression" } });
}

/** The `const` an expression is the value of, looking through `as`, `satisfies` and parentheses. */
function boundName(expr: SgNode): SgNode | null {
  let current = expr;
  for (let parent = current.parent(); parent; current = parent, parent = parent.parent()) {
    const kind = parent.kind();
    if (kind === "parenthesized_expression" || kind === "as_expression" || kind === "satisfies_expression" || kind === "non_null_expression") continue;
    if (kind === "variable_declarator" && parent.field("value")?.equals(current)) {
      const name = parent.field("name");
      return name?.kind() === "identifier" ? name : null;
    }
    return null;
  }
  return null;
}

function objectArg(call: SgNode, index = 0): SgNode | null {
  const arg = argumentsOf(call)[index];
  const target = arg ? unwrap(arg) : null;
  return target?.kind() === "object" ? target : null;
}

/** An object literal, following a `const` across files. */
function literalObject(node: SgNode | null): SgNode | null {
  if (!node) return null;
  const target = unwrap(node);
  if (target.kind() === "object") return target;
  if (target.kind() === "identifier") {
    const value = declaratorOf(target)?.field("value");
    return value ? literalObject(value) : null;
  }
  return null;
}

function stringList(node: SgNode | null): string[] | null {
  const target = node ? unwrap(node) : null;
  if (!target || target.kind() !== "array") return null;
  const out: string[] = [];
  for (const el of target.children().filter((c) => c.isNamed() && c.kind() !== "comment")) {
    const s = stringValue(el);
    if (s === null) return null;
    out.push(s);
  }
  return out;
}

/** Static `resource: ["action"]` entries of a statements object, plus its spreads. */
function statementsOf(object: SgNode | null): { resources: Record<string, string[]>; extends: string[] } {
  const resources: Record<string, string[]> = {};
  const spreads: string[] = [];
  if (!object) return { resources, extends: spreads };
  for (const child of object.children()) {
    if (child.kind() === "spread_element") {
      const inner = child.children().find((c) => c.isNamed());
      if (inner) spreads.push(inner.text());
    }
  }
  for (const p of propertiesOf(object)) {
    const actions = stringList(p.node.kind() === "pair" ? p.value : null);
    if (actions) resources[p.key] = actions;
  }
  return { resources, extends: spreads };
}

// ---------------------------------------------------------------- instances and clients

export function isAuthInstance(node: SgNode): boolean {
  return node.kind() === "call_expression" && isApi(node.field("function"), "betterAuth", SERVER_MODULES);
}

function instanceRecord(call: SgNode): AuthInstance {
  const optionsNode = objectArg(call);
  const databaseNode = propertyValue(propertyOf(optionsNode, "database"));
  let adapter: string | null = null;
  let provider: string | null = null;
  if (databaseNode) {
    const target = unwrap(databaseNode);
    const api = target.kind() === "call_expression" ? apiOf(target.field("function")) : null;
    adapter = (api && ADAPTERS[api.name]) ?? "other";
    if (api && ADAPTERS[api.name]) provider = stringValue(propertyValue(propertyOf(objectArg(target, 1), "provider")));
  }
  return { node: call, optionsNode, nameNode: boundName(call), databaseNode, adapter, provider };
}

/** Every `betterAuth({ ... })` call inside `node`. */
export function findAuthInstances(node: SgNode): AuthInstance[] {
  return calls(node).filter(isAuthInstance).map(instanceRecord);
}

/**
 * The auth instance an expression means: a `betterAuth()` call, a `const`
 * holding one (across files), or a wrapper call around one
 * (`instrument(baseAuth) as typeof baseAuth`) whose first argument does.
 */
export function authInstanceOf(node: SgNode | null, depth = 0): AuthInstance | null {
  if (!node || depth > 6) return null;
  const target = unwrap(node);
  if (target.kind() === "call_expression") {
    if (isAuthInstance(target)) return instanceRecord(target);
    const first = firstArgument(target);
    return first ? authInstanceOf(first, depth + 1) : null;
  }
  if (target.kind() !== "identifier" || GLOBALS.has(target.text())) return null;
  const value = declaratorOf(target)?.field("value");
  return value ? authInstanceOf(value, depth + 1) : null;
}

function clientFrameworkOf(call: SgNode): ClientFramework | null {
  const api = apiOf(call.field("function"));
  return api && api.name === "createAuthClient" ? CLIENT_MODULES[api.module] ?? null : null;
}

function clientRecord(call: SgNode, framework: ClientFramework): AuthClient {
  const optionsNode = objectArg(call);
  return { node: call, optionsNode, nameNode: boundName(call), framework, baseURLNode: propertyValue(propertyOf(optionsNode, "baseURL")) };
}

/** Every `createAuthClient({ ... })` call inside `node`. */
export function findAuthClients(node: SgNode): AuthClient[] {
  const out: AuthClient[] = [];
  for (const call of calls(node)) {
    const framework = clientFrameworkOf(call);
    if (framework) out.push(clientRecord(call, framework));
  }
  return out;
}

/**
 * The client a name means, and the path the name already stands for:
 * `authClient` gives `[]`, `signIn` after `const { signIn } = authClient`
 * gives `["signIn"]`.
 */
function clientBindingOf(name: SgNode, depth = 0): { client: AuthClient; path: string[] } | null {
  if (depth > 6 || GLOBALS.has(name.text())) return null;
  const declarator = declaratorOf(name);
  const value = declarator?.field("value");
  if (!declarator || !value) return null;
  const pattern = declarator.field("name");
  const resolveValue = (expr: SgNode): { client: AuthClient; path: string[] } | null => {
    const target = unwrap(expr);
    if (target.kind() === "call_expression") {
      const framework = clientFrameworkOf(target);
      return framework ? { client: clientRecord(target, framework), path: [] } : null;
    }
    if (target.kind() === "identifier") return clientBindingOf(target, depth + 1);
    return null;
  };
  const base = resolveValue(value);
  if (!base) return null;
  if (pattern?.kind() === "identifier") return base;
  if (pattern?.kind() === "object_pattern") {
    for (const child of pattern.children()) {
      if (child.kind() === "shorthand_property_identifier_pattern" && child.text() === name.text()) return { ...base, path: [...base.path, child.text()] };
      if (child.kind() === "pair_pattern" && child.field("value")?.text() === name.text()) {
        const key = child.field("key");
        if (key) return { ...base, path: [...base.path, key.kind() === "string" ? unquote(key.text()) : key.text()] };
      }
    }
  }
  return null;
}

/** The client an expression means: a `createAuthClient()` call or a `const` holding one, across files. */
export function authClientOf(node: SgNode | null): AuthClient | null {
  if (!node) return null;
  const target = unwrap(node);
  if (target.kind() === "call_expression") {
    const framework = clientFrameworkOf(target);
    return framework ? clientRecord(target, framework) : null;
  }
  if (target.kind() !== "identifier") return null;
  const binding = clientBindingOf(target);
  return binding && binding.path.length === 0 ? binding.client : null;
}

// ---------------------------------------------------------------- plugins and options

type Owner = { node: SgNode; optionsNode: SgNode | null };

function pluginsOf(owner: Owner, side: "server" | "client"): Plugin[] {
  const array = propertyValue(propertyOf(owner.optionsNode, "plugins"));
  const target = array ? unwrap(array) : null;
  if (!target || target.kind() !== "array") return [];
  const out: Plugin[] = [];
  for (const el of target.children().filter((c) => c.isNamed() && c.kind() !== "comment" && c.kind() !== "spread_element")) {
    const value = unwrap(el);
    const callee = value.kind() === "call_expression" ? value.field("function") : value;
    const api = apiOf(callee);
    const optionsNode = value.kind() === "call_expression" ? objectArg(value) : null;
    if (api) {
      out.push({ node: el, name: api.name, module: api.module, builtIn: true, side, ownerNode: owner.node, optionsNode });
      continue;
    }
    let module: string | null = null;
    if (callee?.kind() === "identifier") {
      const imp = callee.getRoot().root().findAll({ rule: { kind: "import_statement" } })
        .find((s) => s.findAll({ rule: { kind: "import_specifier" } }).some((spec) => (spec.field("alias") ?? spec.field("name"))?.text() === callee.text()) ||
          s.find({ rule: { kind: "import_clause" } })?.children().some((c) => c.kind() === "identifier" && c.text() === callee.text()));
      const source = imp?.field("source");
      if (source) module = unquote(source.text());
    }
    out.push({ node: el, name: callee?.text() ?? value.text(), module, builtIn: false, side, ownerNode: owner.node, optionsNode });
  }
  return out;
}

/** Every plugin of the auth instances and clients inside `node`, server and client. */
export function findPlugins(node: SgNode): Plugin[] {
  return [
    ...findAuthInstances(node).flatMap((i) => pluginsOf(i, "server")),
    ...findAuthClients(node).flatMap((c) => pluginsOf(c, "client")),
  ];
}

/** Every plugin of one instance or client. */
export function pluginsOfOwner(owner: AuthInstance | AuthClient): Plugin[] {
  return pluginsOf(owner, isAuthInstance(owner.node) ? "server" : "client");
}

/** The value node at a dotted path of an instance's, client's or plugin's options (`session.cookieCache.maxAge`); null when it isn't written. */
export function optionOf(owner: { optionsNode: SgNode | null }, path: string): SgNode | null {
  let current: SgNode | null = owner.optionsNode;
  const keys = path.split(".");
  for (const [i, key] of keys.entries()) {
    const value = propertyValue(propertyOf(current, key));
    if (!value) return null;
    if (i === keys.length - 1) return value;
    current = literalObject(value);
  }
  return null;
}

/** The social providers of the auth instances inside `node`. */
export function findSocialProviders(node: SgNode): SocialProvider[] {
  const out: SocialProvider[] = [];
  for (const instance of findAuthInstances(node)) {
    const providers = literalObject(propertyValue(propertyOf(instance.optionsNode, "socialProviders")));
    for (const p of propertiesOf(providers)) {
      const optionsNode = literalObject(p.value);
      out.push({
        node: p.node,
        provider: p.key,
        ownerNode: instance.node,
        optionsNode,
        clientIdNode: propertyValue(propertyOf(optionsNode, "clientId")),
        clientSecretNode: propertyValue(propertyOf(optionsNode, "clientSecret")),
      });
    }
  }
  return out;
}

// ---------------------------------------------------------------- calls

/** Every `auth.api.<endpoint>(...)` call inside `node` whose `auth` resolves to a `betterAuth()` instance. */
export function findApiCalls(node: SgNode): ApiCall[] {
  const out: ApiCall[] = [];
  for (const call of calls(node)) {
    const fn = call.field("function");
    if (fn?.kind() !== "member_expression") continue;
    const api = fn.field("object");
    const endpointNode = fn.field("property");
    if (api?.kind() !== "member_expression" || api.field("property")?.text() !== "api" || !endpointNode) continue;
    const authNode = api.field("object")!;
    const instance = authInstanceOf(authNode);
    if (!instance) continue;
    const argumentNode = firstArgument(call);
    const args = argumentNode ? literalObject(argumentNode) : null;
    const asResponse = propertyValue(propertyOf(args, "asResponse"))?.text() === "true";
    out.push({
      node: call,
      endpoint: endpointNode.text(),
      endpointNode,
      authNode,
      instanceNode: instance.node,
      argumentNode,
      headersNode: propertyValue(propertyOf(args, "headers")),
      bodyNode: propertyValue(propertyOf(args, "body")),
      queryNode: propertyValue(propertyOf(args, "query")),
      asResponse,
    });
  }
  return out;
}

/** The member path of a callee down to its root name: `authClient.signIn.social` gives `authClient` and `[signIn, social]` (with the property nodes). */
function memberPath(callee: SgNode): { root: SgNode; segments: SgNode[] } | null {
  const segments: SgNode[] = [];
  let current = callee;
  while (current.kind() === "member_expression") {
    const property = current.field("property");
    const object = current.field("object");
    if (!property || !object || property.kind() !== "property_identifier") return null;
    segments.unshift(property);
    current = object;
  }
  return current.kind() === "identifier" ? { root: current, segments } : null;
}

const HOOK = /^use[A-Z]/;

const LOCAL_CANDIDATES = "__betterAuthClientCandidates";

/**
 * Names declared in a file that may hold a client: a `const` whose value
 * calls `createAuthClient` or is another name (an alias or destructuring).
 * Other local names can't, so they skip resolution.
 */
function localCandidates(node: SgNode): Set<string> {
  return perFile(LOCAL_CANDIDATES, node, (root) => {
    const out = new Set<string>();
    for (const d of root.findAll({ rule: { kind: "variable_declarator" } })) {
      const value = d.field("value");
      const name = d.field("name");
      if (!value || !name) continue;
      const target = unwrap(value);
      if (target.kind() !== "identifier" && !(target.kind() === "call_expression" && target.text().includes("createAuthClient"))) continue;
      if (name.kind() === "identifier") out.add(name.text());
      for (const id of name.findAll({ rule: { any: [{ kind: "shorthand_property_identifier_pattern" }, { kind: "identifier" }] } })) out.add(id.text());
    }
    return out;
  });
}

/** Every call on an auth client inside `node`: methods, nested methods, destructured methods and hooks. */
export function findClientCalls(node: SgNode): ClientCall[] {
  const out: ClientCall[] = [];
  const file = node.getRoot().root();
  const imported = importedNames(file);
  const local = localCandidates(file);
  // An imported name means the same binding throughout the file (shadowing aside), so it resolves once.
  const byImport = new Map<string, ReturnType<typeof clientBindingOf>>();
  for (const call of calls(node)) {
    const fn = call.field("function");
    if (!fn) continue;
    const path = memberPath(fn);
    if (!path) continue;
    const { root, segments } = path;
    const name = root.text();
    if (GLOBALS.has(name) || (!imported.has(name) && !local.has(name))) continue;
    let binding: ReturnType<typeof clientBindingOf>;
    if (imported.has(name) && !local.has(name)) {
      const cached = byImport.get(name);
      if (cached === undefined) {
        binding = clientBindingOf(root);
        byImport.set(name, binding);
      } else binding = cached;
    } else binding = clientBindingOf(root);
    if (!binding) continue;
    const names = [...binding.path, ...segments.map((s) => s.text())];
    if (names.length === 0) continue;
    const method = names.join(".");
    out.push({
      node: call,
      method,
      methodNode: segments.at(-1) ?? null,
      clientNode: binding.client.node,
      argumentNode: firstArgument(call),
      hook: HOOK.test(names.at(-1)!),
    });
  }
  return out;
}

const SESSION_METHODS = new Set(["getSession", "useSession"]);

/** Session reads inside `node`: `auth.api.getSession(...)` on the server, `getSession()`/`useSession()` on a client. */
export function findSessionCalls(node: SgNode): SessionCall[] {
  const server: SessionCall[] = findApiCalls(node).filter((c) => c.endpoint === "getSession")
    .map((c) => ({ node: c.node, side: "server", method: c.endpoint, headersNode: c.headersNode, hook: false }));
  const client: SessionCall[] = findClientCalls(node).filter((c) => SESSION_METHODS.has(c.method))
    .map((c) => ({ node: c.node, side: "client", method: c.method, headersNode: null, hook: c.hook }));
  return [...server, ...client].sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

// ---------------------------------------------------------------- hooks

function pathsChecked(handler: SgNode | null): string[] {
  if (!handler) return [];
  const out: string[] = [];
  const isPath = (n: SgNode | null) => n?.kind() === "member_expression" && n.field("property")?.text() === "path";
  for (const bin of handler.findAll({ rule: { kind: "binary_expression" } })) {
    const op = bin.field("operator")?.text();
    if (op !== "===" && op !== "==") continue;
    const left = bin.field("left");
    const right = bin.field("right");
    const value = isPath(left) ? stringValue(right) : isPath(right) ? stringValue(left) : null;
    if (value !== null) out.push(value);
  }
  for (const call of handler.findAll({ rule: { kind: "call_expression" } })) {
    const fn = call.field("function");
    if (fn?.kind() === "member_expression" && fn.field("property")?.text() === "startsWith" && isPath(fn.field("object"))) {
      const value = stringValue(firstArgument(call));
      if (value !== null) out.push(`${value}*`);
    }
  }
  for (const sw of handler.findAll({ rule: { kind: "switch_statement" } })) {
    const value = sw.field("value");
    const inner = value ? value.children().find((c) => c.isNamed()) : null;
    if (!isPath(inner ?? null)) continue;
    for (const c of sw.findAll({ rule: { kind: "switch_case" } })) {
      const v = stringValue(c.field("value"));
      if (v !== null) out.push(v);
    }
  }
  return out;
}

/** The `hooks.before` and `hooks.after` of the auth instances inside `node`, with the paths each handler checks. */
export function findRequestHooks(node: SgNode): RequestHook[] {
  const out: RequestHook[] = [];
  for (const instance of findAuthInstances(node)) {
    const hooks = literalObject(propertyValue(propertyOf(instance.optionsNode, "hooks")));
    for (const timing of ["before", "after"] as const) {
      const value = propertyValue(propertyOf(hooks, timing));
      if (!value) continue;
      const target = unwrap(value);
      const wrapped = target.kind() === "call_expression" && isApi(target.field("function"), "createAuthMiddleware");
      const handlerNode = wrapped ? argumentsOf(target).at(-1) ?? null : target;
      out.push({ node: target, timing, handlerNode, paths: pathsChecked(handlerNode), ownerNode: instance.node });
    }
  }
  return out;
}

/** The `databaseHooks.<model>.<operation>.<before|after>` handlers of the auth instances inside `node`. */
export function findDatabaseHooks(node: SgNode): DatabaseHook[] {
  const out: DatabaseHook[] = [];
  for (const instance of findAuthInstances(node)) {
    const models = literalObject(propertyValue(propertyOf(instance.optionsNode, "databaseHooks")));
    for (const model of propertiesOf(models)) {
      for (const operation of propertiesOf(literalObject(model.value))) {
        for (const timing of propertiesOf(literalObject(operation.value))) {
          if (timing.key !== "before" && timing.key !== "after") continue;
          out.push({ node: timing.node, model: model.key, operation: operation.key, timing: timing.key, handlerNode: timing.value, ownerNode: instance.node });
        }
      }
    }
  }
  return out;
}

// ---------------------------------------------------------------- endpoints

function enclosingPair(node: SgNode): SgNode | null {
  let current = node;
  for (let parent = current.parent(); parent; current = parent, parent = parent.parent()) {
    const kind = parent.kind();
    if (kind === "parenthesized_expression" || kind === "as_expression" || kind === "satisfies_expression") continue;
    return kind === "pair" && parent.field("value")?.equals(current) ? parent : null;
  }
  return null;
}

/** Every `createAuthEndpoint(path, options, handler)` inside `node`: the endpoints a plugin of the app's own adds. */
export function findEndpoints(node: SgNode): Endpoint[] {
  const out: Endpoint[] = [];
  for (const call of calls(node)) {
    if (!isApi(call.field("function"), "createAuthEndpoint")) continue;
    const args = argumentsOf(call);
    const path = stringValue(args[0]);
    const options = literalObject(args.length >= 3 ? args[1] ?? null : null);
    const methodValue = propertyValue(propertyOf(options, "method"));
    const method = stringValue(methodValue) ?? stringList(methodValue)?.join(",") ?? null;
    const use = propertyValue(propertyOf(options, "use"));
    const requiresSession = !!use && unwrap(use).kind() === "array" &&
      unwrap(use).children().some((c) => c.kind() === "identifier" && isApi(c, "sessionMiddleware"));
    const pair = enclosingPair(call);
    const key = pair?.field("key")?.text() ?? null;
    let pluginId: string | null = null;
    const endpoints = pair?.parent();
    const endpointsPair = endpoints ? enclosingPair(endpoints) : null;
    if (endpointsPair?.field("key")?.text() === "endpoints") pluginId = stringValue(propertyValue(propertyOf(endpointsPair.parent(), "id")));
    out.push({ node: call, path, method, key, pluginId, handlerNode: args.at(-1) ?? null, requiresSession });
  }
  return out;
}

// ---------------------------------------------------------------- access control

/** Every `createAccessControl(statement)` inside `node`. */
export function findAccessControls(node: SgNode): AccessControl[] {
  return calls(node).filter((c) => isApi(c.field("function"), "createAccessControl")).map((call) => {
    const statementNode = literalObject(firstArgument(call));
    return { node: call, nameNode: boundName(call), statementNode, ...statementsOf(statementNode) };
  });
}

function accessControlCallOf(node: SgNode | null, depth = 0): SgNode | null {
  if (!node || depth > 6) return null;
  const target = unwrap(node);
  if (target.kind() === "call_expression") return isApi(target.field("function"), "createAccessControl") ? target : null;
  if (target.kind() !== "identifier") return null;
  const value = declaratorOf(target)?.field("value");
  return value ? accessControlCallOf(value, depth + 1) : null;
}

/** Every `ac.newRole({ ... })` inside `node` whose `ac` comes from `createAccessControl()`. */
export function findRoles(node: SgNode): Role[] {
  const out: Role[] = [];
  for (const call of calls(node)) {
    const fn = call.field("function");
    if (fn?.kind() !== "member_expression" || fn.field("property")?.text() !== "newRole") continue;
    const accessControlNode = accessControlCallOf(fn.field("object"));
    if (!accessControlNode) continue;
    const nameNode = boundName(call);
    const statementsNode = objectArg(call);
    const { resources, extends: spreads } = statementsOf(statementsNode);
    out.push({ node: call, name: nameNode?.text() ?? null, nameNode, accessControlNode, statementsNode, permissions: resources, extends: spreads });
  }
  return out;
}

// ---------------------------------------------------------------- handlers

/** Where the auth instances are mounted inside `node`: framework handlers and `auth.handler`. */
export function findHandlers(node: SgNode): Handler[] {
  const out: Handler[] = [];
  for (const call of calls(node)) {
    const api = apiOf(call.field("function"));
    const known = api ? HANDLERS[api.name] : undefined;
    if (!api || !known || known[1] !== api.module) continue;
    const first = firstArgument(call);
    const authNode = known[0] === "svelte-kit" ? propertyValue(propertyOf(first ? unwrap(first) : null, "auth")) : first;
    out.push({ node: call, framework: known[0], authNode, instanceNode: authInstanceOf(authNode)?.node ?? null });
  }
  for (const member of node.findAll({ rule: { kind: "member_expression", has: { field: "property", regex: "^handler$" } } })) {
    const object = member.field("object");
    const instance = authInstanceOf(object);
    if (instance) out.push({ node: member, framework: "fetch", authNode: object, instanceNode: instance.node });
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}
