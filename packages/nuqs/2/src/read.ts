import { type SgNode } from "codemod/ast-grep";
import { symbols } from "codemod/semantic";

import { apiOf, languageOf, namedChildren, strip } from "./bindings.ts";
import { propertyKey, resolve, staticValue, type Known } from "./values.ts";

// ---- Records ----------------------------------------------------------------

/** How a parser reads and writes its URL value. */
export type ParserType =
  | "string"
  | "integer"
  | "float"
  | "boolean"
  | "timestamp"
  | "isoDateTime"
  | "isoDate"
  | "hex"
  | "index"
  | "json"
  | "stringLiteral"
  | "numberLiteral"
  | "stringEnum"
  | "array"
  | "nativeArray"
  | "custom";

/** The URL-update options a parser, hook or setter call sets. */
export interface Options {
  /** The last options object read (`withOptions({...})`, the hook's or the call's second argument). */
  node: SgNode | null;
  history?: "push" | "replace";
  shallow?: boolean;
  scroll?: boolean;
  throttleMs?: number;
  clearOnDefault?: boolean;
  /** `limitUrlUpdates: throttle(ms)` or `debounce(ms)`. */
  limitUrlUpdates?: RateLimit;
  /** Options set to something that isn't a literal, by name (`startTransition` is always one). */
  computed: string[];
  /** `...rest` spreads in an options object: they may set any option. */
  spreadNodes: SgNode[];
}

export interface RateLimit {
  method: "throttle" | "debounce";
  timeMs: number;
}

export interface Parser {
  /** The expression as written where it is used. */
  node: SgNode;
  type: ParserType;
  /** The nuqs export the parser starts from (`parseAsInteger`, `parseAsStringLiteral(...)`, `createParser(...)`); null for a key with no parser (a string). */
  factoryNode: SgNode | null;
  /** The values of a `stringLiteral`/`numberLiteral`/`stringEnum` parser; null when they aren't literals. */
  literals: (string | number)[] | null;
  literalsNode: SgNode | null;
  /** An array parser's item parser, and its separator (`","` unless given). */
  item: Parser | null;
  separator: string | null;
  /** A `custom` parser's functions, and a `json` parser's validator. */
  parseNode: SgNode | null;
  serializeNode: SgNode | null;
  eqNode: SgNode | null;
  validatorNode: SgNode | null;
  /** `withDefault(x)` (or a `defaultValue` option): the node, and its value when it is a literal. */
  defaultNode: SgNode | null;
  defaultKnown: boolean;
  defaultValue: unknown;
  options: Options;
}

export interface QueryKey {
  /** The state key: `useQueryState`'s first argument, or the key in `useQueryStates`' map. */
  key: string;
  /** The key in the URL, after `urlKeys`. */
  urlKey: string;
  keyNode: SgNode;
  /** Null when the parser is computed (a call to a local function, a conditional...). */
  parser: Parser | null;
  /** The hook's options under the parser's own (`withOptions` wins). */
  options: Options;
}

export interface QueryState {
  /** The `useQueryState` / `useQueryStates` call. */
  node: SgNode;
  kind: "single" | "multiple";
  /** The keys it reads, when they are known. */
  keys: QueryKey[];
  /** The key or key map is computed, so `keys` is incomplete. */
  dynamic: boolean;
  /** The key (single) or the key map (multiple) as written. */
  keysNode: SgNode | null;
  /**
   * A single key that comes from a function parameter (`({ param = "open" }) => useQueryState(param)`):
   * the parameter's name, and its default when that is a string. Callers decide the key.
   */
  keyParameterNode: SgNode | null;
  keyParameterDefault: string | null;
  /** The hook's own options (`useQueryStates`' second argument). */
  options: Options;
  urlKeys: Record<string, string> | null;
  urlKeysNode: SgNode | null;
  /** `const [value, setValue] = ...`: the value pattern and the setter name. */
  valueNode: SgNode | null;
  setterNode: SgNode | null;
  /** `const state = ...` (not destructured). */
  bindingNode: SgNode | null;
}

export interface SetterCall {
  node: SgNode;
  /** The hook call the setter came from. */
  stateNode: SgNode;
  valueNode: SgNode | null;
  /** The value is a function of the previous value. */
  updater: boolean;
  /** The value is `null`: the key (or every key) is removed. */
  clear: boolean;
  /** For `useQueryStates`, an object literal's entries. */
  patch: { key: string; valueNode: SgNode }[] | null;
  options: Options;
}

export interface ParserDeclaration {
  /** The `variable_declarator`. */
  node: SgNode;
  nameNode: SgNode;
  name: string;
  exported: boolean;
  parser: Parser;
}

export interface KeyMapUse {
  /** The `createSerializer` / `createSearchParamsCache` / `createLoader` call. */
  node: SgNode;
  kind: "serializer" | "cache" | "loader";
  keys: QueryKey[];
  dynamic: boolean;
  keysNode: SgNode | null;
  urlKeys: Record<string, string> | null;
}

export interface Adapter {
  /** The JSX element. */
  node: SgNode;
  /** `nuqs/adapters/next/app`, `nuqs/adapters/react-router/v7`... */
  module: string;
  name: string;
}

// ---- Helpers -------------------------------------------------------------------

export function args(call: SgNode): SgNode[] {
  return namedChildren(call.field("arguments"));
}

function emptyOptions(): Options {
  return { node: null, computed: [], spreadNodes: [] };
}

const OPTION_TYPES: Record<string, (value: unknown) => boolean> = {
  history: (v) => v === "push" || v === "replace",
  shallow: (v) => typeof v === "boolean",
  scroll: (v) => typeof v === "boolean",
  throttleMs: (v) => typeof v === "number",
  clearOnDefault: (v) => typeof v === "boolean",
  limitUrlUpdates: (v) => typeof v === "object" && v !== null,
};

/** `throttle(300)` / `debounce(300)` from nuqs, with a literal time. */
function rateLimitOf(expr: SgNode | null | undefined): Known {
  const call = resolve(expr);
  if (!call) return { known: true, value: undefined };
  const unknown: Known = { known: false, node: call };
  if (!call.is("call_expression")) return unknown;
  const method = apiOf(call.field("function"))?.name;
  if (method !== "throttle" && method !== "debounce") return unknown;
  const timeMs = staticValue(args(call)[0]);
  if (!timeMs.known || typeof timeMs.value !== "number") return unknown;
  return { known: true, value: { method, timeMs: timeMs.value } satisfies RateLimit };
}

/** Reads an options object onto `base` (a copy): its literal options, computed ones and spreads. */
export function readOptions(expr: SgNode | null | undefined, base: Options = emptyOptions()): Options {
  const out: Options = { ...base, computed: [...base.computed], spreadNodes: [...base.spreadNodes] };
  const object = resolve(expr);
  if (!object) return out;
  out.node = strip(expr);
  if (!object.is("object")) {
    out.spreadNodes.push(object);
    return out;
  }
  for (const entry of namedChildren(object)) {
    if (entry.is("spread_element")) {
      const inner = resolve(namedChildren(entry)[0]);
      if (inner?.is("object")) Object.assign(out, readOptions(inner, out), { node: out.node });
      else out.spreadNodes.push(entry);
      continue;
    }
    const key = entry.is("pair") ? propertyKey(entry.field("key")) : entry.is("shorthand_property_identifier") ? entry.text() : null;
    if (key === null || key === "urlKeys" || key === "defaultValue" || key === "parse" || key === "serialize" || key === "eq") continue;
    const valueNode = entry.is("pair") ? entry.field("value") : entry;
    const value: Known = key === "limitUrlUpdates" ? rateLimitOf(valueNode) : staticValue(valueNode);
    const check = OPTION_TYPES[key];
    if (check && value.known && check(value.value)) {
      (out as unknown as Record<string, unknown>)[key] = value.value;
      out.computed = out.computed.filter((name) => name !== key);
    } else if (!out.computed.includes(key)) {
      out.computed.push(key);
      delete (out as unknown as Record<string, unknown>)[key];
    }
  }
  return out;
}

function mergeOptions(base: Options, over: Options): Options {
  const merged: Options = { ...base, ...stripUndefined(over), computed: [...base.computed], spreadNodes: [...base.spreadNodes, ...over.spreadNodes] };
  for (const name of over.computed) if (!merged.computed.includes(name)) merged.computed.push(name);
  for (const name of Object.keys(OPTION_TYPES)) {
    if ((over as unknown as Record<string, unknown>)[name] !== undefined) {
      merged.computed = merged.computed.filter((c) => c !== name);
    }
  }
  merged.node = over.node ?? base.node;
  return merged;
}

function stripUndefined(options: Options): Partial<Options> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(options)) {
    if (value !== undefined && key !== "computed" && key !== "spreadNodes" && key !== "node") out[key] = value;
  }
  return out as Partial<Options>;
}

// ---- Parsers -------------------------------------------------------------------

const BASE_PARSERS: Record<string, ParserType> = {
  parseAsString: "string",
  parseAsInteger: "integer",
  parseAsFloat: "float",
  parseAsBoolean: "boolean",
  parseAsTimestamp: "timestamp",
  parseAsIsoDateTime: "isoDateTime",
  parseAsIsoDate: "isoDate",
  parseAsHex: "hex",
  parseAsIndex: "index",
};

const FACTORIES: Record<string, ParserType> = {
  parseAsArrayOf: "array",
  parseAsNativeArrayOf: "nativeArray",
  parseAsStringLiteral: "stringLiteral",
  parseAsNumberLiteral: "numberLiteral",
  parseAsStringEnum: "stringEnum",
  parseAsJson: "json",
  createParser: "custom",
};

function blank(node: SgNode, type: ParserType, factoryNode: SgNode | null): Parser {
  return {
    node,
    type,
    factoryNode,
    literals: null,
    literalsNode: null,
    item: null,
    separator: null,
    parseNode: null,
    serializeNode: null,
    eqNode: null,
    validatorNode: null,
    defaultNode: null,
    defaultKnown: false,
    defaultValue: undefined,
    options: emptyOptions(),
  };
}

/** The parser type a `parseAsX` export names. */
function baseType(node: SgNode): ParserType | null {
  const api = apiOf(node);
  return (api && BASE_PARSERS[api.name]) || null;
}

function factoryType(callee: SgNode): ParserType | null {
  const api = apiOf(callee);
  return (api && FACTORIES[api.name]) || null;
}

/**
 * The parser an expression is, read statically: through `const`s and imports,
 * `withDefault`/`withOptions` chains, and each factory's literal arguments.
 * Null when the expression isn't a parser nuqs's exports build in a way that
 * can be read (a local function's result, a conditional...).
 */
export function parserOf(expr: SgNode | null | undefined): Parser | null {
  const written = strip(expr);
  const node = resolve(expr);
  if (!written || !node) return null;
  const parser = readParser(node);
  return parser ? { ...parser, node: written } : null;
}

function readParser(node: SgNode): Parser | null {
  const base = baseType(node);
  if (base) return blank(node, base, node);
  if (!node.is("call_expression")) return null;
  const callee = strip(node.field("function"));
  if (!callee) return null;

  // parser.withDefault(x) / parser.withOptions({...})
  if (callee.is("member_expression")) {
    const method = callee.field("property")?.text();
    if (method === "withDefault" || method === "withOptions") {
      const inner = parserOf(callee.field("object"));
      if (!inner) return null;
      const argument = args(node)[0] ?? null;
      if (method === "withOptions") return { ...inner, options: readOptions(argument, inner.options) };
      const value = staticValue(argument);
      return { ...inner, defaultNode: argument, defaultKnown: value.known, defaultValue: value.known ? value.value : undefined };
    }
  }

  const type = factoryType(callee);
  if (!type) return null;
  const parser = blank(node, type, node);
  const [first, second] = args(node);
  switch (type) {
    case "array":
    case "nativeArray": {
      parser.item = parserOf(first);
      if (!parser.item) return null;
      if (type === "array") {
        const separator = second ? staticValue(second) : { known: true as const, value: "," };
        if (!separator.known || typeof separator.value !== "string") return null;
        parser.separator = separator.value;
      }
      return parser;
    }
    case "stringLiteral":
    case "numberLiteral":
    case "stringEnum": {
      parser.literalsNode = first ?? null;
      const values = staticValue(first);
      const scalar = type === "numberLiteral" ? "number" : "string";
      if (values.known && Array.isArray(values.value) && values.value.every((v) => typeof v === scalar)) {
        parser.literals = values.value as (string | number)[];
      }
      return parser;
    }
    case "json":
      parser.validatorNode = first ?? null;
      return parser;
    case "custom":
      return readCustom(parser, resolve(first));
  }
  return parser;
}

function readCustom(parser: Parser, object: SgNode | null): Parser | null {
  if (!object?.is("object")) return parser;
  for (const entry of namedChildren(object)) {
    const key = entry.is("pair") ? propertyKey(entry.field("key"))
      : entry.is("method_definition") ? entry.field("name")?.text() ?? null
      : entry.is("shorthand_property_identifier") ? entry.text()
      : null;
    const value = entry.is("pair") ? entry.field("value") : entry;
    if (key === "parse") parser.parseNode = value;
    if (key === "serialize") parser.serializeNode = value;
    if (key === "eq") parser.eqNode = value;
  }
  return parser;
}

// ---- Key maps --------------------------------------------------------------------

function readKeyMap(
  expr: SgNode | null | undefined,
  hook: Options,
  urlKeys: Record<string, string> | null,
): { keys: QueryKey[]; dynamic: boolean } {
  const map = resolve(expr);
  if (!map?.is("object")) return { keys: [], dynamic: true };
  const keys: QueryKey[] = [];
  let dynamic = false;
  for (const entry of namedChildren(map)) {
    if (entry.is("spread_element")) {
      const inner = readKeyMap(namedChildren(entry)[0], hook, urlKeys);
      keys.push(...inner.keys);
      dynamic ||= inner.dynamic;
      continue;
    }
    const keyNode = entry.is("pair") ? entry.field("key") : entry;
    const key = entry.is("pair") ? propertyKey(keyNode) : entry.is("shorthand_property_identifier") ? entry.text() : null;
    if (key === null || !keyNode) {
      dynamic = true;
      continue;
    }
    const parser = parserOf(entry.is("pair") ? entry.field("value") : entry);
    keys.push({
      key,
      urlKey: urlKeys?.[key] ?? key,
      keyNode,
      parser,
      options: parser ? mergeOptions(hook, parser.options) : hook,
    });
  }
  return { keys, dynamic };
}

function readUrlKeys(options: SgNode | null | undefined): { urlKeys: Record<string, string> | null; node: SgNode | null; known: boolean } {
  const object = resolve(options);
  if (!object?.is("object")) return { urlKeys: null, node: null, known: !object };
  for (const entry of namedChildren(object)) {
    if (entry.is("spread_element")) return { urlKeys: null, node: entry, known: false };
    if (!entry.is("pair") || propertyKey(entry.field("key")) !== "urlKeys") continue;
    const value = staticValue(entry.field("value"));
    if (!value.known || typeof value.value !== "object" || value.value === null) {
      return { urlKeys: null, node: entry.field("value"), known: false };
    }
    const out: Record<string, string> = {};
    for (const [key, url] of Object.entries(value.value)) if (typeof url === "string") out[key] = url;
    return { urlKeys: out, node: entry.field("value"), known: true };
  }
  return { urlKeys: null, node: null, known: true };
}

// ---- Query states -------------------------------------------------------------

/** Every `useQueryState` / `useQueryStates` call under `node`. */
export function findQueryStates(node: SgNode): QueryState[] {
  if (!node.text().includes("useQueryState")) return [];
  return node
    .findAll({ rule: { kind: "call_expression" } })
    .filter((call) => {
      const name = apiOf(call.field("function"))?.name;
      return name === "useQueryState" || name === "useQueryStates";
    })
    .map(queryStateOfCall);
}

/** The query state a call to `useQueryState(s)` is, or that `node` (a setter or value use) comes from. */
export function queryStateOf(node: SgNode): QueryState | null {
  const call = node.is("call_expression") ? node : null;
  if (call && ["useQueryState", "useQueryStates"].includes(apiOf(call.field("function"))?.name ?? "")) {
    return queryStateOfCall(call);
  }
  const definition = symbols(languageOf(node)).definition.get(node)?.[0]?.node;
  const declarator = definition?.is("variable_declarator") ? definition : definition?.ancestors().find((a) => a.is("variable_declarator"));
  const value = strip(declarator?.field("value"));
  if (!value?.is("call_expression")) return null;
  const name = apiOf(value.field("function"))?.name;
  return name === "useQueryState" || name === "useQueryStates" ? queryStateOfCall(value) : null;
}

function queryStateOfCall(call: SgNode): QueryState {
  const kind = apiOf(call.field("function"))?.name === "useQueryStates" ? "multiple" : "single";
  const [first, second] = args(call);
  const binding = bindingOf(call);
  if (kind === "multiple") {
    const hook = readOptions(second);
    const urlKeys = readUrlKeys(second);
    const map = readKeyMap(first, hook, urlKeys.urlKeys);
    return {
      node: call,
      kind,
      keys: map.keys,
      dynamic: map.dynamic || !urlKeys.known,
      keysNode: first ?? null,
      keyParameterNode: null,
      keyParameterDefault: null,
      options: hook,
      urlKeys: urlKeys.urlKeys,
      urlKeysNode: urlKeys.node,
      ...binding,
    };
  }

  const key = staticValue(first);
  const keyNode = first ?? call;
  const known = key.known && typeof key.value === "string";
  let parser = second ? parserOf(second) : blank(call, "string", null);
  if (second && !parser) parser = optionsParser(call, second);
  return {
    node: call,
    kind,
    keys: known
      ? [{ key: key.value as string, urlKey: key.value as string, keyNode, parser, options: parser?.options ?? emptyOptions() }]
      : [],
    dynamic: !known,
    keysNode: first ?? null,
    ...(known ? { keyParameterNode: null, keyParameterDefault: null } : keyParameterOf(first)),
    options: parser?.options ?? emptyOptions(),
    urlKeys: null,
    urlKeysNode: null,
    ...binding,
  };
}

function keyParameterOf(key: SgNode | undefined): Pick<QueryState, "keyParameterNode" | "keyParameterDefault"> {
  const none = { keyParameterNode: null, keyParameterDefault: null };
  const name = strip(key);
  if (!name?.is("identifier")) return none;
  const definition = symbols(languageOf(name)).definition.get(name)?.[0];
  const node = definition?.nameNode ?? definition?.node;
  if (!node || !node.ancestors().some((a) => a.is("formal_parameters"))) return none;
  const assignment = [node, ...node.ancestors()].find((a) => a.is("object_assignment_pattern") || a.is("assignment_pattern"));
  const left = assignment?.field("left");
  const fallback = left && left.text() === node.text() ? staticValue(assignment!.field("right")) : null;
  return {
    keyParameterNode: node,
    keyParameterDefault: fallback?.known && typeof fallback.value === "string" ? fallback.value : null,
  };
}

/** `useQueryState("q", { defaultValue, history, parse, serialize })`: the options form. */
function optionsParser(call: SgNode, options: SgNode): Parser | null {
  const object = resolve(options);
  if (!object?.is("object")) return null;
  const hasParse = namedChildren(object).some(
    (entry) => (entry.is("pair") && propertyKey(entry.field("key")) === "parse") || (entry.is("method_definition") && entry.field("name")?.text() === "parse"),
  );
  const parser = hasParse ? readCustom(blank(call, "custom", object), object)! : blank(call, "string", null);
  parser.options = readOptions(options);
  for (const entry of namedChildren(object)) {
    if (entry.is("pair") && propertyKey(entry.field("key")) === "defaultValue") {
      const value = staticValue(entry.field("value"));
      parser.defaultNode = entry.field("value");
      parser.defaultKnown = value.known;
      parser.defaultValue = value.known ? value.value : undefined;
    }
  }
  return parser;
}

function bindingOf(call: SgNode): Pick<QueryState, "valueNode" | "setterNode" | "bindingNode"> {
  let parent = call.parent();
  while (parent && (parent.is("parenthesized_expression") || parent.is("as_expression") || parent.is("satisfies_expression"))) {
    parent = parent.parent();
  }
  const pattern = parent?.is("variable_declarator") ? parent.field("name") : null;
  if (pattern?.is("identifier")) return { valueNode: null, setterNode: null, bindingNode: pattern };
  if (pattern?.is("array_pattern")) {
    const [value, setter] = pattern.children().filter((c) => c.isNamed() || c.text() === ",").reduce<(SgNode | null)[]>(
      (slots, child) => {
        if (child.text() === ",") slots.push(null);
        else slots[slots.length - 1] = child;
        return slots;
      },
      [null],
    );
    return { valueNode: value ?? null, setterNode: setter?.is("identifier") ? setter : null, bindingNode: null };
  }
  return { valueNode: null, setterNode: null, bindingNode: null };
}

// ---- Setter calls --------------------------------------------------------------

/** Uses of a binding, the binding itself left out, deduped and in file order. */
function usesOf(binding: SgNode): SgNode[] {
  const seen = new Set<string>();
  return (symbols(languageOf(binding)).references.get(binding) ?? [])
    .map((edge) => edge.node)
    .filter((use) => !use.equals(binding) && use.is("identifier"))
    .filter((use) => {
      const key = `${use.getRoot().filename()}:${use.range().start.index}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .sort((a, b) => a.range().start.index - b.range().start.index);
}

/** Every call of a query state's setter. */
export function findSetterCalls(state: QueryState): SetterCall[] {
  if (!state.setterNode) return [];
  return usesOf(state.setterNode)
    .filter((use) => use.parent()?.is("call_expression") && use.parent()!.field("function")?.equals(use))
    .map((use) => setterCallOf(state, use.parent()!));
}

/** Uses of the setter that aren't calls: passed to a function, returned, put in an array or object. */
export function setterValueUsesOf(state: QueryState): SgNode[] {
  if (!state.setterNode) return [];
  return usesOf(state.setterNode).filter(
    (use) => !(use.parent()?.is("call_expression") && use.parent()!.field("function")?.equals(use)),
  );
}

function setterCallOf(state: QueryState, call: SgNode): SetterCall {
  const [value, options] = args(call);
  const resolved = resolve(value);
  const updater = !!resolved && (resolved.is("arrow_function") || resolved.is("function_expression") || resolved.is("function"));
  let patch: SetterCall["patch"] = null;
  if (state.kind === "multiple" && resolved?.is("object")) {
    patch = [];
    for (const entry of namedChildren(resolved)) {
      const key = entry.is("pair") ? propertyKey(entry.field("key")) : entry.is("shorthand_property_identifier") ? entry.text() : null;
      if (key === null) {
        patch = null;
        break;
      }
      patch.push({ key, valueNode: entry.is("pair") ? entry.field("value")! : entry });
    }
  }
  return {
    node: call,
    stateNode: state.node,
    valueNode: value ?? null,
    updater,
    clear: !!resolved?.is("null"),
    patch,
    options: readOptions(options),
  };
}

/** The reads of a query state's value: uses of the value name, or of each destructured key. */
export function findValueReads(state: QueryState): { key: string | null; node: SgNode }[] {
  const value = state.valueNode;
  if (!value) return [];
  if (value.is("identifier")) return usesOf(value).map((node) => ({ key: state.kind === "single" ? state.keys[0]?.key ?? null : null, node }));
  if (value.is("object_pattern")) {
    const reads: { key: string | null; node: SgNode }[] = [];
    for (const entry of namedChildren(value)) {
      if (entry.is("shorthand_property_identifier_pattern")) {
        reads.push(...usesOf(entry).map((node) => ({ key: entry.text(), node })));
      } else if (entry.is("pair_pattern")) {
        const local = entry.field("value");
        const key = propertyKey(entry.field("key"));
        if (local?.is("identifier")) reads.push(...usesOf(local).map((node) => ({ key, node })));
      }
    }
    return reads;
  }
  return [];
}

// ---- Declarations and other uses ------------------------------------------------

/** Every `const` whose value is a parser built from nuqs's exports. */
export function findParsers(node: SgNode): ParserDeclaration[] {
  if (!/parseAs|createParser/.test(node.text())) return [];
  const out: ParserDeclaration[] = [];
  for (const declarator of node.findAll({ rule: { kind: "variable_declarator" } })) {
    const nameNode = declarator.field("name");
    const value = strip(declarator.field("value"));
    if (!nameNode?.is("identifier") || !value) continue;
    if (value.is("identifier") && !apiOf(value)) continue; // an alias of another const
    const parser = parserOf(value);
    if (!parser) continue;
    out.push({
      node: declarator,
      nameNode,
      name: nameNode.text(),
      exported: !!declarator.ancestors().find((a) => a.is("export_statement")),
      parser,
    });
  }
  return out;
}

const KEY_MAP_USERS: Record<string, KeyMapUse["kind"]> = {
  createSerializer: "serializer",
  createSearchParamsCache: "cache",
  createLoader: "loader",
};

/** Every `createSerializer`, `createSearchParamsCache` and `createLoader` call. */
export function findKeyMapUses(node: SgNode): KeyMapUse[] {
  if (!/createSerializer|createSearchParamsCache|createLoader/.test(node.text())) return [];
  return node
    .findAll({ rule: { kind: "call_expression" } })
    .flatMap((call) => {
      const kind = KEY_MAP_USERS[apiOf(call.field("function"))?.name ?? ""];
      if (!kind) return [];
      const [first, second] = args(call);
      const urlKeys = readUrlKeys(second);
      const map = readKeyMap(first, emptyOptions(), urlKeys.urlKeys);
      return [{ node: call, kind, keys: map.keys, dynamic: map.dynamic || !urlKeys.known, keysNode: first ?? null, urlKeys: urlKeys.urlKeys }];
    });
}

/** Every `<NuqsAdapter>` element. */
export function findAdapters(node: SgNode): Adapter[] {
  if (!node.text().includes("Adapter")) return [];
  return node
    .findAll({ rule: { any: [{ kind: "jsx_element" }, { kind: "jsx_self_closing_element" }] } })
    .flatMap((element) => {
      const tag = element.is("jsx_element") ? element.field("open_tag")?.field("name") : element.field("name");
      const api = apiOf(tag);
      if (!api || !api.module.startsWith("nuqs/adapters/")) return [];
      return [{ node: element, module: api.module, name: api.name }];
    });
}
