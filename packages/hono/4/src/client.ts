import type { SgNode } from "codemod/ast-grep";
import { appNodeOf, routeTable, type TableEntry } from "./app.ts";
import { apiOf, args, definitionOf, findApiCalls, importedDeclaration, isApi, stringOf, unwrap, valueOf } from "./bindings.ts";

/** `hc<AppType>(baseUrl, options?)` from `hono/client`. */
export interface Client {
  node: SgNode;
  /** The name it is declared with, or null. */
  nameNode: SgNode | null;
  /** The app type argument (`AppType`, `typeof app`), or null. */
  typeNode: SgNode | null;
  /** The app the type names, through type aliases and `typeof`, in any workspace file; null when it can't tell. */
  appNode: SgNode | null;
  urlNode: SgNode | null;
}

/** A request through an RPC client: `client.posts[":id"].$get(...)`. */
export interface ClientCall {
  /** The `$get(...)` call, or the `$url` member read. */
  node: SgNode;
  /** The `hc()` call the client comes from. */
  clientNode: SgNode;
  /** `GET`, `POST`... from `$get`, `$post`; null for `$url` and `$path`. */
  method: string | null;
  /** The path its segments spell (`/posts/:id`); `index` is the parent path. Null when a segment is not static. */
  path: string | null;
  /** The request argument (`{ param, json, query }`), or null. */
  argNode: SgNode | null;
  /** The app the client's type names, or null. */
  appNode: SgNode | null;
}

const VERBS = new Set(["$get", "$post", "$put", "$delete", "$patch", "$options", "$url", "$path", "$ws"]);

function declaredName(node: SgNode): SgNode | null {
  let holder = node.parent();
  while (holder && (holder.is("parenthesized_expression") || holder.is("as_expression"))) holder = holder.parent();
  return holder?.is("variable_declarator") && holder.field("name")?.is("identifier") ? holder.field("name") : null;
}

/** The app a type names: `typeof app`, an alias of it (any workspace file), `ReturnType<...>` is not followed. */
function appOfType(type: SgNode | null | undefined, depth = 0): SgNode | null {
  const node = unwrap(type);
  if (!node || depth > 6) return null;
  if (node.is("type_query")) {
    const target = node.children().find((c) => c.isNamed());
    return target ? appNodeOf(target) : null;
  }
  if (node.is("type_identifier")) {
    let definition = definitionOf(node);
    // Definitions stop at imports; follow a (type-only) import into its module.
    if (definition && [definition, ...definition.ancestors()].some((a) => a.is("import_statement"))) definition = importedDeclaration(definition);
    const alias = definition && [definition, ...definition.ancestors()].find((a) => a.is("type_alias_declaration"));
    return alias ? appOfType(alias.field("value"), depth + 1) : null;
  }
  return null;
}

function clientRecord(call: SgNode): Client {
  const typeArgs = call.field("type_arguments");
  const typeNode = typeArgs?.children().find((c) => c.isNamed()) ?? null;
  return { node: call, nameNode: declaredName(call), typeNode, appNode: appOfType(typeNode), urlNode: args(call)[0] ?? null };
}

/** `hc()` calls in `node`'s subtree. */
export function findClients(node: SgNode): Client[] {
  return findApiCalls(node, ["hc"]).map((c) => clientRecord(c.node));
}

/** The `hc()` call an expression evaluates to (a client name, imported or not), or null. */
function clientOf(node: SgNode | null | undefined): SgNode | null {
  const value = unwrap(node);
  if (!value) return null;
  if (value.is("call_expression") && isApi(value.field("function"), "hc")) return value;
  if (value.is("identifier")) {
    const bound = valueOf(value);
    return bound ? clientOf(bound) : null;
  }
  return null;
}

/** Requests through RPC clients in `node`'s subtree. */
export function findClientCalls(node: SgNode): ClientCall[] {
  const out: ClientCall[] = [];
  for (const member of node.findAll({ rule: { kind: "member_expression", has: { field: "property", regex: "^\\$(get|post|put|delete|patch|options|url|path|ws)$" } } })) {
    const verb = member.field("property")!.text();
    if (!VERBS.has(verb)) continue;
    const segments: (string | null)[] = [];
    let current = unwrap(member.field("object"));
    while (current && (current.is("member_expression") || current.is("subscript_expression"))) {
      segments.unshift(current.is("member_expression") ? (current.field("property")?.text() ?? null) : stringOf(current.field("index")));
      current = unwrap(current.field("object"));
    }
    const client = clientOf(current);
    if (!client) continue;
    const parent = member.parent();
    const called = !!parent?.is("call_expression") && parent.field("function")?.key() === member.key();
    const static_ = segments.every((s): s is string => s !== null);
    let path: string | null = null;
    if (static_) {
      const parts = segments as string[];
      if (parts.at(-1) === "index") parts.pop();
      path = "/" + parts.join("/");
    }
    const isRequest = !["$url", "$path"].includes(verb);
    out.push({
      node: called ? parent! : member,
      clientNode: client,
      method: isRequest && verb !== "$ws" ? verb.slice(1).toUpperCase() : verb === "$ws" ? "GET" : null,
      path,
      argNode: called ? (args(parent!)[0] ?? null) : null,
      appNode: appOfType(client.field("type_arguments")?.children().find((c) => c.isNamed())),
    });
  }
  return out;
}

/** The route a client call reaches in its app's route table (same method, or `ALL`, and path), or null. */
export function routeOf(call: ClientCall): TableEntry | null {
  if (!call.appNode || call.path === null) return null;
  const normalize = (p: string) => (p.length > 1 ? p.replace(/\/$/, "") : p);
  return (
    routeTable(call.appNode).find(
      (e) =>
        e.kind === "route" &&
        !!e.paths?.some((p) => normalize(p) === normalize(call.path!)) &&
        (call.method === null || e.methods.includes(call.method) || e.methods.includes("ALL")),
    ) ?? null
  );
}

export { apiOf };
