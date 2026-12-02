import type { SgNode } from "codemod/ast-grep";
import {
  argumentsOf, constValueOf, declaratorOf, firstArgument, functionOf, importBindings, optionsObjectOf, propertiesOf, propertyOf,
  isKeyExpression, propertyValue, queryKeyOf, returnedExpression, unwrap, type QueryKey,
} from "./lib.ts";
import { QUERY_MODULES } from "./project.ts";

/** The Query export a name or `ns.name` means, through its import binding. */
export const queryApiOf = importBindings(QUERY_MODULES);

export type QueryKind = "query" | "suspense" | "infinite" | "suspense-infinite" | "prefetch" | "prefetch-infinite" | "options" | "infinite-options" | "queries-entry" | "client";

/** Query 4 exports that take one query's options, by kind. */
const QUERY_APIS: Record<string, QueryKind> = {
  useQuery: "query", createQuery: "query",
  useSuspenseQuery: "suspense",
  useInfiniteQuery: "infinite", createInfiniteQuery: "infinite",
  useSuspenseInfiniteQuery: "suspense-infinite",
  usePrefetchQuery: "prefetch",
  usePrefetchInfiniteQuery: "prefetch-infinite",
  queryOptions: "options",
  infiniteQueryOptions: "infinite-options",
};
/** Exports that take `{ queries: [...] }`. */
const QUERIES_APIS = new Set(["useQueries", "useSuspenseQueries", "createQueries"]);
const MUTATION_APIS: Record<string, "mutation" | "options"> = { useMutation: "mutation", createMutation: "mutation", mutationOptions: "options" };
const CLIENT_HOOKS = new Set(["useQueryClient"]);

/** QueryClient methods, by what their first argument is. */
export const CLIENT_METHODS: Record<string, "filters" | "queryKey" | "options" | "mutationKey" | "mutationFilters"> = {
  invalidateQueries: "filters", refetchQueries: "filters", cancelQueries: "filters", removeQueries: "filters", resetQueries: "filters",
  isFetching: "filters", getQueriesData: "filters", setQueriesData: "filters",
  getQueryData: "queryKey", setQueryData: "queryKey", getQueryState: "queryKey", setQueryDefaults: "queryKey", getQueryDefaults: "queryKey",
  fetchQuery: "options", prefetchQuery: "options", ensureQueryData: "options",
  fetchInfiniteQuery: "options", prefetchInfiniteQuery: "options",
  setMutationDefaults: "mutationKey", getMutationDefaults: "mutationKey",
  isMutating: "mutationFilters",
};

function calls(node: SgNode): SgNode[] {
  const own = node.kind() === "call_expression" ? [node] : [];
  return [...own, ...node.findAll({ rule: { kind: "call_expression" } })];
}

function apiOfCall(call: SgNode): string | null {
  const callee = call.field("function");
  return callee ? queryApiOf(callee) : null;
}

/** The name a call's result is declared as: `const { data } = useQuery(...)` gives the pattern node. */
function declaredAs(call: SgNode): SgNode | null {
  let parent = call.parent();
  while (parent && ["parenthesized_expression", "as_expression", "satisfies_expression", "await_expression"].includes(parent.kind() as string)) parent = parent.parent();
  return parent?.kind() === "variable_declarator" ? parent.field("name") : null;
}

/**
 * The `queryOptions()` / `infiniteQueryOptions()` / `mutationOptions()` call
 * an options argument comes from: a `const` holding one, or a call of a
 * function that returns one (`todoOptions(id)`), across files.
 */
export function optionsSourceOf(argument: SgNode | null, apis: readonly string[] = ["queryOptions", "infiniteQueryOptions"]): SgNode | null {
  if (!argument) return null;
  let target = unwrap(argument);
  for (let depth = 0; depth < 6; depth++) {
    if (target.kind() === "arrow_function" || target.kind() === "function_expression") {
      const returned = returnedExpression(target);
      if (!returned) return null;
      target = returned;
      continue;
    }
    if (target.kind() === "identifier") {
      const value = constValueOf(target);
      if (!value) return null;
      target = value;
      continue;
    }
    if (target.kind() !== "call_expression") return null;
    const api = apiOfCall(target);
    if (api && apis.includes(api)) return target;
    const callee = target.field("function");
    const fn = callee ? functionOf(callee) : null;
    const returned = fn ? returnedExpression(fn) : null;
    if (!returned) return null;
    target = returned;
  }
  return null;
}

/** Arguments of a call, unwrapped. */
function args(call: SgNode): SgNode[] {
  return argumentsOf(call).map(unwrap);
}

const isObject = (node: SgNode | undefined): node is SgNode => node?.kind() === "object";

/**
 * True when a call is written in Query 4's positional form, key first:
 * `useQuery(['todos'], fetchTodos, { staleTime })`, `fetchQuery(key, fn)`.
 * One argument that isn't a key (an object, `todoOptions`) is the options form.
 */
function isPositional(list: SgNode[]): boolean {
  if (list.length === 0) return false;
  if (list.length > 1) return true;
  return !isObject(list[0]) && isKeyExpression(list[0]!);
}

export interface Query {
  /** The call: `useQuery(...)`, `queryOptions(...)`, `queryClient.fetchQuery(...)`, or the object of a `useQueries` entry. */
  node: SgNode;
  /** The Query export (or client method) used. */
  api: string;
  kind: QueryKind;
  /** `options`: one options object (`useQuery({ queryKey, queryFn })`); `positional`: key first (`useQuery(key, fn, options)`). */
  form: "options" | "positional";
  /** The options argument as written; in the positional form, the key argument. */
  argumentNode: SgNode | null;
  /** The inline options object: the argument, or what its getter returns; in the positional form, the trailing options object, if any. */
  optionsNode: SgNode | null;
  /** The getter around the options, when they are passed as one. */
  getterNode: SgNode | null;
  /** When the options aren't inline: the `queryOptions()` call they come from, if it can be followed. */
  sourceNode: SgNode | null;
  /** From the inline options, or else from the source's. */
  queryKeyNode: SgNode | null;
  queryFnNode: SgNode | null;
  key: QueryKey | null;
  /** What the result is declared as (`data` or `{ data, isLoading }`), or null. */
  resultNode: SgNode | null;
}

function positionalQuery(node: SgNode, api: string, kind: QueryKind, list: SgNode[]): Query {
  const [keyNode, second, third] = list;
  const optionsNode = isObject(second) ? second : isObject(third) ? third : null;
  const queryFnNode = second && !isObject(second) ? second : propertyValue(propertyOf(optionsNode, "queryFn"));
  return {
    node, api, kind, form: "positional", argumentNode: keyNode!, optionsNode, getterNode: null, sourceNode: null,
    queryKeyNode: keyNode!, queryFnNode, key: queryKeyOf(keyNode), resultNode: declaredAs(node),
  };
}

function queryFrom(node: SgNode, api: string, kind: QueryKind, argument: SgNode | null): Query {
  const { argumentNode, objectNode, getterNode } = kind === "queries-entry" ? { argumentNode: node, objectNode: node, getterNode: null } : optionsObjectOf(argument);
  const sourceNode = objectNode ? null : optionsSourceOf(argumentNode);
  const effective = objectNode ?? (sourceNode ? optionsObjectOf(firstArgument(sourceNode)).objectNode : null);
  const queryKeyNode = propertyValue(propertyOf(effective, "queryKey"));
  return {
    node, api, kind, form: "options", argumentNode, optionsNode: objectNode, getterNode, sourceNode,
    queryKeyNode,
    queryFnNode: propertyValue(propertyOf(effective, "queryFn")),
    key: queryKeyOf(queryKeyNode),
    resultNode: kind === "queries-entry" ? null : declaredAs(node),
  };
}

/** Entries of `queries`: object literals in an array, or what a `.map()` callback returns. */
function queriesEntries(options: SgNode | null): SgNode[] {
  const value = propertyValue(propertyOf(options, "queries"));
  if (!value) return [];
  const queries = unwrap(value);
  if (queries.kind() === "array") return queries.children().filter((c) => unwrap(c).kind() === "object").map(unwrap);
  if (queries.kind() === "call_expression" && queries.field("function")?.field("property")?.text() === "map") {
    const callback = firstArgument(queries);
    const returned = callback ? returnedExpression(callback) : null;
    return returned?.kind() === "object" ? [returned] : [];
  }
  return [];
}

/**
 * Every query inside `node`: query hooks (`useQuery`, `createQuery`,
 * and their suspense, infinite and prefetch forms), in either form,
 * `queryOptions()` calls, each entry of `useQueries()`, and client fetch
 * methods on a resolved query client.
 */
export function findQueries(node: SgNode): Query[] {
  const out: Query[] = [];
  for (const call of calls(node)) {
    const api = apiOfCall(call);
    if (api && QUERY_APIS[api]) {
      const list = args(call);
      out.push(isPositional(list) ? positionalQuery(call, api, QUERY_APIS[api]!, list) : queryFrom(call, api, QUERY_APIS[api]!, firstArgument(call)));
    } else if (api && QUERIES_APIS.has(api)) {
      const { objectNode } = optionsObjectOf(firstArgument(call));
      for (const entry of queriesEntries(objectNode)) out.push(queryFrom(entry, api, "queries-entry", entry));
    }
  }
  for (const c of findClientCalls(node)) {
    if (CLIENT_METHODS[c.method] !== "options") continue;
    const list = args(c.node);
    out.push(isPositional(list) ? positionalQuery(c.node, c.method, "client", list) : queryFrom(c.node, c.method, "client", c.argumentNode));
  }
  return out.sort((a, b) => a.node.range().start.index - b.node.range().start.index);
}

/** The query a call or `useQueries` entry is, or null. */
export function queryOf(node: SgNode): Query | null {
  return findQueries(node).find((q) => q.node.equals(node)) ?? null;
}

export interface Mutation {
  node: SgNode;
  api: string;
  kind: "mutation" | "options";
  /** `options`: one options object; `positional`: `useMutation(fn, options)` or `useMutation(key, fn, options)`. */
  form: "options" | "positional";
  argumentNode: SgNode | null;
  optionsNode: SgNode | null;
  getterNode: SgNode | null;
  sourceNode: SgNode | null;
  mutationKeyNode: SgNode | null;
  mutationFnNode: SgNode | null;
  /** `onMutate`, `onSuccess`, `onError`, `onSettled`, as written. */
  callbacks: Record<string, SgNode>;
  resultNode: SgNode | null;
}

/** Every `useMutation()` / `createMutation()` and `mutationOptions()` call inside `node`. */
export function findMutations(node: SgNode): Mutation[] {
  const out: Mutation[] = [];
  for (const call of calls(node)) {
    const api = apiOfCall(call);
    const kind = api ? MUTATION_APIS[api] : undefined;
    if (!api || !kind) continue;
    const list = args(call);
    if (list.length > 1 || (list[0] && !isObject(list[0]) && !optionsSourceOf(list[0], ["mutationOptions"]))) {
      const keyed = list[0] && isKeyExpression(list[0]) ? list[0] : null;
      const rest = keyed ? list.slice(1) : list;
      const fn = rest[0] && !isObject(rest[0]) ? rest[0] : null;
      const optionsNode = rest.find(isObject) ?? null;
      const callbacks: Record<string, SgNode> = {};
      for (const p of propertiesOf(optionsNode)) if (["onMutate", "onSuccess", "onError", "onSettled"].includes(p.key)) callbacks[p.key] = p.value;
      out.push({
        node: call, api, kind, form: "positional", argumentNode: list[0]!, optionsNode, getterNode: null, sourceNode: null,
        mutationKeyNode: keyed ?? propertyValue(propertyOf(optionsNode, "mutationKey")),
        mutationFnNode: fn ?? propertyValue(propertyOf(optionsNode, "mutationFn")),
        callbacks, resultNode: declaredAs(call),
      });
      continue;
    }
    const { argumentNode, objectNode, getterNode } = optionsObjectOf(firstArgument(call));
    const sourceNode = objectNode ? null : optionsSourceOf(argumentNode, ["mutationOptions"]);
    const effective = objectNode ?? (sourceNode ? optionsObjectOf(firstArgument(sourceNode)).objectNode : null);
    const callbacks: Record<string, SgNode> = {};
    for (const p of propertiesOf(effective)) if (["onMutate", "onSuccess", "onError", "onSettled"].includes(p.key)) callbacks[p.key] = p.value;
    out.push({
      node: call, api, kind, form: "options", argumentNode, optionsNode: objectNode, getterNode, sourceNode,
      mutationKeyNode: propertyValue(propertyOf(effective, "mutationKey")),
      mutationFnNode: propertyValue(propertyOf(effective, "mutationFn")),
      callbacks, resultNode: declaredAs(call),
    });
  }
  return out;
}

export interface QueryClientDef {
  /** `new QueryClient(...)` or `useQueryClient()`. */
  node: SgNode;
  kind: "new" | "hook";
  /** The name it is declared as, or null. */
  nameNode: SgNode | null;
  /** The constructor's options (`defaultOptions`), or null. */
  optionsNode: SgNode | null;
}

function clientDefOf(expr: SgNode): QueryClientDef | null {
  const node = unwrap(expr);
  if (node.kind() === "new_expression") {
    const ctor = node.field("constructor");
    if (!ctor || queryApiOf(ctor) !== "QueryClient") return null;
    const args = node.field("arguments");
    const options = args?.children().find((c) => c.isNamed() && c.kind() !== "comment") ?? null;
    return { node, kind: "new", nameNode: declaredAs(node), optionsNode: options && unwrap(options).kind() === "object" ? unwrap(options) : null };
  }
  if (node.kind() === "call_expression") {
    const api = apiOfCall(node);
    if (api && CLIENT_HOOKS.has(api)) return { node, kind: "hook", nameNode: declaredAs(node), optionsNode: null };
  }
  return null;
}

/** Every query client made inside `node`. */
export function findQueryClients(node: SgNode): QueryClientDef[] {
  const out: QueryClientDef[] = [];
  for (const n of node.findAll({ rule: { any: [{ kind: "new_expression" }, { kind: "call_expression" }] } })) {
    const def = clientDefOf(n);
    if (def) out.push(def);
  }
  return out;
}

/** The query client an expression is or names (across files), or null. */
export function queryClientOf(node: SgNode): QueryClientDef | null {
  const target = unwrap(node);
  if (target.kind() === "identifier") {
    const value = declaratorOf(target)?.field("value");
    return value ? clientDefOf(value) : null;
  }
  return clientDefOf(target);
}

export interface ClientCall {
  node: SgNode;
  method: string;
  /** The object the method is called on. */
  receiverNode: SgNode;
  /** The client it resolves to; null when it can't be followed (a parameter, a context field, `this.queryClient`). */
  client: QueryClientDef | null;
  argumentNode: SgNode | null;
  /** The filters object (`invalidateQueries({ queryKey })`), when the method takes one and it is inline. */
  filtersNode: SgNode | null;
  queryKeyNode: SgNode | null;
  key: QueryKey | null;
  /** `exact: true` in the filters. */
  exact: boolean;
}

export interface FindClientCallsOptions {
  /** Also calls whose receiver can't be followed to a client, in files that import Query. Default false. */
  unresolved?: boolean;
}

/** Calls of QueryClient methods inside `node`. */
export function findClientCalls(node: SgNode, options: FindClientCallsOptions = {}): ClientCall[] {
  const out: ClientCall[] = [];
  let importsQuery: boolean | undefined;
  for (const call of calls(node)) {
    const callee = call.field("function");
    if (callee?.kind() !== "member_expression") continue;
    const method = callee.field("property")?.text() ?? "";
    const takes = CLIENT_METHODS[method];
    const receiver = callee.field("object");
    if (!takes || !receiver) continue;
    const client = queryClientOf(receiver);
    if (!client) {
      if (!options.unresolved) continue;
      importsQuery ??= call.getRoot().root().findAll({ rule: { kind: "import_statement" } }).some((imp) => QUERY_MODULES.has((imp.field("source")?.text() ?? "").slice(1, -1)));
      if (!importsQuery) continue;
    }
    const list = args(call);
    const argument = list[0] ?? null;
    let object = isObject(argument ?? undefined) ? argument : null;
    let queryKeyNode: SgNode | null = null;
    if (takes === "queryKey" || takes === "mutationKey") queryKeyNode = argument;
    else if (argument && !object && takes !== "options" && isKeyExpression(argument)) {
      // Query 4 filters may put the key first: `invalidateQueries(['todos'], { exact: true })`.
      queryKeyNode = argument;
      object = isObject(list[1]) ? list[1] : null;
    } else if (takes === "options" && isPositional(list)) queryKeyNode = argument;
    else if (takes === "filters" || takes === "options") queryKeyNode = propertyValue(propertyOf(object, "queryKey"));
    else if (takes === "mutationFilters") queryKeyNode = propertyValue(propertyOf(object, "mutationKey"));
    out.push({
      node: call, method, receiverNode: receiver, client, argumentNode: argument,
      filtersNode: takes === "filters" || takes === "mutationFilters" ? object : null,
      queryKeyNode, key: queryKeyOf(queryKeyNode),
      exact: propertyValue(propertyOf(object, "exact"))?.text() === "true",
    });
  }
  return out;
}
