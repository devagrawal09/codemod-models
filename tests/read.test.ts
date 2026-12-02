import { test } from "node:test";
import assert from "node:assert/strict";

import { output, run } from "./harness.ts";

const keysOf = `return findQueryStates(root).map((s) => ({
  kind: s.kind,
  dynamic: s.dynamic,
  keys: s.keys.map((k) => ({
    key: k.key,
    url: k.urlKey,
    type: k.parser?.type ?? null,
    default: k.parser?.defaultKnown ? k.parser.defaultValue : k.parser?.defaultNode?.text() ?? null,
    literals: k.parser?.literals ?? null,
    separator: k.parser?.separator ?? null,
    item: k.parser?.item?.type ?? null,
  })),
}));`;

// ---- Single keys -------------------------------------------------------------

test("a key with no parser is a string with no default", async () => {
  const r = await run(keysOf, {
    "a.tsx": `import { useQueryState } from "nuqs";\nexport function A() { const [q, setQ] = useQueryState("q"); return null; }\n`,
  });
  assert.deepEqual(output(r), [
    { kind: "single", dynamic: false, keys: [{ key: "q", url: "q", type: "string", default: null, literals: null, separator: null, item: null }] },
  ]);
});

test("each built-in parser has its type, and withDefault gives the default's value", async () => {
  const r = await run(
    `return findQueryStates(root).map((s) => [s.keys[0].key, s.keys[0].parser.type, s.keys[0].parser.defaultValue ?? null]);`,
    {
      "a.tsx": `import { useQueryState, parseAsInteger, parseAsBoolean, parseAsFloat, parseAsIsoDate } from "nuqs";
export function A() {
  const [page] = useQueryState("page", parseAsInteger.withDefault(1));
  const [open] = useQueryState("open", parseAsBoolean.withDefault(false));
  const [ratio] = useQueryState("ratio", parseAsFloat);
  const [day] = useQueryState("day", parseAsIsoDate);
  return null;
}
`,
    },
  );
  assert.deepEqual(output(r), [
    ["page", "integer", 1],
    ["open", "boolean", false],
    ["ratio", "float", null],
    ["day", "isoDate", null],
  ]);
});

test("literal parsers list their values through as const and imported consts", async () => {
  const r = await run(keysOf, {
    "tabs.ts": `import { parseAsStringLiteral } from "nuqs";
export const TABS = ["readme", "source"] as const;
export const tabParser = parseAsStringLiteral(TABS).withOptions({ shallow: true, clearOnDefault: true });
`,
    "page.tsx": `import { useQueryState } from "nuqs";
import { tabParser } from "./tabs";
export function Page() { const [tab] = useQueryState("tab", tabParser.withDefault("readme")); return null; }
`,
  }, { on: "page.tsx" });
  assert.deepEqual(output(r, "page.tsx"), [
    { kind: "single", dynamic: false, keys: [{ key: "tab", url: "tab", type: "stringLiteral", default: "readme", literals: ["readme", "source"], separator: null, item: null }] },
  ]);
});

test("options from withOptions reach the key, later calls winning", async () => {
  const r = await run(`const [k] = findQueryStates(root)[0].keys; const { node, ...o } = k.options; return o;`, {
    "a.tsx": `import { useQueryState, parseAsString } from "nuqs";
export function A() {
  const [q] = useQueryState("q", parseAsString.withOptions({ history: "push", shallow: true }).withOptions({ shallow: false, throttleMs: 300 }));
  return null;
}
`,
  });
  assert.deepEqual(output(r), { computed: [], spreadNodes: [], history: "push", shallow: false, throttleMs: 300 });
});

test("limitUrlUpdates gives its throttle or debounce method and time", async () => {
  const r = await run(`return findQueryStates(root).map((s) => s.keys[0].options.limitUrlUpdates ?? s.keys[0].options.computed);`, {
    "a.tsx": `import { useQueryState, parseAsString, debounce, throttle } from "nuqs";
export function A({ wait }) {
  const [q] = useQueryState("q", parseAsString.withOptions({ limitUrlUpdates: debounce(250) }));
  const [r] = useQueryState("r", parseAsString.withOptions({ limitUrlUpdates: throttle(100) }));
  const [s] = useQueryState("s", parseAsString.withOptions({ limitUrlUpdates: debounce(wait) }));
  return null;
}
`,
  });
  assert.deepEqual(output(r), [{ method: "debounce", timeMs: 250 }, { method: "throttle", timeMs: 100 }, ["limitUrlUpdates"]]);
});

test("the options-object form gives a default and options for a string key", async () => {
  const r = await run(`const s = findQueryStates(root)[0]; return [s.keys[0].parser.type, s.keys[0].parser.defaultValue, s.options.history];`, {
    "a.tsx": `import { useQueryState } from "nuqs";\nexport function A() { const [q] = useQueryState("q", { defaultValue: "", history: "replace" }); return null; }\n`,
  });
  assert.deepEqual(output(r), ["string", "", "replace"]);
});

test("a default that isn't a literal is kept as its node", async () => {
  const r = await run(keysOf, {
    "a.tsx": `import { useQueryState, parseAsInteger } from "nuqs";\nexport function A({ start }) { const [p] = useQueryState("p", parseAsInteger.withDefault(start)); return null; }\n`,
  });
  assert.equal((output(r) as any)[0].keys[0].default, "start");
});

test("a key computed at runtime makes the state dynamic, with no keys", async () => {
  const r = await run(keysOf, {
    "a.tsx": `import { useQueryState } from "nuqs";\nexport function A({ name }) { const [v] = useQueryState(name); return null; }\n`,
  });
  assert.deepEqual(output(r), [{ kind: "single", dynamic: true, keys: [] }]);
});

test("a key taken from a parameter names the parameter and its default, for callers to decide", async () => {
  const r = await run(`const s = findQueryStates(root)[0]; return [s.dynamic, s.keyParameterNode?.text(), s.keyParameterDefault];`, {
    "a.tsx": `import { useQueryState, parseAsBoolean } from "nuqs";
export function Section({ paramKey = "open" }: { paramKey?: string }) { const [o] = useQueryState(paramKey, parseAsBoolean); return null; }
`,
  });
  assert.deepEqual(output(r), [true, "paramKey", "open"]);
});

// ---- Multiple keys -------------------------------------------------------------

test("a key map read through a const gives each key, its parser and urlKeys", async () => {
  const r = await run(keysOf, {
    "a.tsx": `import { useQueryStates, parseAsArrayOf, parseAsString, parseAsStringLiteral } from "nuqs";
const params = {
  range: parseAsStringLiteral(["7d", "30d"] as const).withDefault("7d"),
  users: parseAsArrayOf(parseAsString, "|").withDefault([]),
};
export function A() { const [state, setState] = useQueryStates(params, { urlKeys: { users: "u" } }); return null; }
`,
  });
  assert.deepEqual(output(r), [
    {
      kind: "multiple",
      dynamic: false,
      keys: [
        { key: "range", url: "range", type: "stringLiteral", default: "7d", literals: ["7d", "30d"], separator: null, item: null },
        { key: "users", url: "u", type: "array", default: [], literals: null, separator: "|", item: "string" },
      ],
    },
  ]);
});

test("a key map built at runtime is dynamic", async () => {
  const r = await run(`return findQueryStates(root).map((s) => [s.dynamic, s.keys.length]);`, {
    "a.tsx": `import { useQueryStates } from "nuqs";
function keyMap(fields) { return Object.fromEntries(fields.map((f) => [f, null])); }
export function A({ fields }) { const [q] = useQueryStates(keyMap(fields)); return null; }
`,
  });
  assert.deepEqual(output(r), [[true, 0]]);
});

test("a parser built by a local function leaves that key's parser null but keeps the key", async () => {
  const r = await run(keysOf, {
    "a.tsx": `import { useQueryStates, parseAsStringLiteral } from "nuqs";
function literal(values) { return parseAsStringLiteral(values); }
export function A({ values }) { const [q] = useQueryStates({ view: literal(values), mode: parseAsStringLiteral(values) }); return null; }
`,
  });
  const [state] = output(r) as any[];
  assert.deepEqual(state.keys.map((k: any) => [k.key, k.type, k.literals]), [["view", null, null], ["mode", "stringLiteral", null]]);
});

test("hook options sit under each parser's own options", async () => {
  const r = await run(`return findQueryStates(root)[0].keys.map((k) => [k.key, k.options.history, k.options.shallow]);`, {
    "a.tsx": `import { useQueryStates, parseAsString } from "nuqs";
export function A() {
  const [q] = useQueryStates({ a: parseAsString, b: parseAsString.withOptions({ history: "replace" }) }, { history: "push", shallow: false });
  return null;
}
`,
  });
  assert.deepEqual(output(r), [["a", "push", false], ["b", "replace", false]]);
});

test("an options spread is reported, since it may set any option", async () => {
  const r = await run(`const s = findQueryStates(root)[0]; return [s.options.history, s.options.spreadNodes.map((n) => n.text()), s.options.computed];`, {
    "a.tsx": `import { useQueryStates, parseAsString } from "nuqs";
export function A(opts) { const [q] = useQueryStates({ a: parseAsString }, { history: "replace", ...opts, startTransition: go }); return null; }
`,
  });
  assert.deepEqual(output(r), ["replace", ["...opts"], ["startTransition"]]);
});

// ---- Bindings, setters and reads ----------------------------------------------

test("setter calls give the value, updater and clear flags, and their options", async () => {
  const r = await run(
    `const s = findQueryStates(root)[0];
     return findSetterCalls(s).map((c) => [c.valueNode?.text(), c.updater, c.clear, c.options.shallow ?? null]);`,
    {
      "a.tsx": `import { useQueryState, parseAsInteger } from "nuqs";
export function A() {
  const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(1));
  const next = () => setPage((p) => p + 1);
  void setPage(3, { shallow: false });
  setPage(null);
  return null;
}
`,
    },
  );
  assert.deepEqual(output(r), [
    ["(p) => p + 1", true, false, null],
    ["3", false, false, false],
    ["null", false, true, null],
  ]);
});

test("a useQueryStates setter called with an object gives its patch by key", async () => {
  const r = await run(
    `return findSetterCalls(findQueryStates(root)[0]).map((c) => c.patch?.map((p) => [p.key, p.valueNode.text()]) ?? null);`,
    {
      "a.tsx": `import { useQueryStates, parseAsString } from "nuqs";
export function A() {
  const [q, setQ] = useQueryStates({ a: parseAsString, b: parseAsString });
  setQ({ a: "x", b: null });
  setQ((old) => ({ ...old, a: "y" }));
  return null;
}
`,
    },
  );
  assert.deepEqual(output(r), [[["a", '"x"'], ["b", "null"]], null]);
});

test("setter uses that aren't calls are listed apart", async () => {
  const r = await run(`return setterValueUsesOf(findQueryStates(root)[0]).map((n) => n.parent().parent().text());`, {
    "a.tsx": `import { useQueryState } from "nuqs";
export function A() { const [q, setQ] = useQueryState("q"); return <Input onChange={setQ} />; }
`,
  });
  assert.deepEqual(output(r), ["onChange={setQ}"]);
});

test("value reads name the key they read, for destructured keys too", async () => {
  const r = await run(`return findQueryStates(root).flatMap((s) => findValueReads(s).map((v) => [v.key, v.node.parent().text()]));`, {
    "a.tsx": `import { useQueryState, useQueryStates, parseAsString } from "nuqs";
export function A() {
  const [tab] = useQueryState("tab");
  const [{ q, mode: m }] = useQueryStates({ q: parseAsString, mode: parseAsString });
  return [tab.length, q.trim(), m.at(0)];
}
`,
  });
  assert.deepEqual(output(r), [["tab", "tab.length"], ["q", "q.trim"], ["mode", "m.at"]]);
});

test("queryStateOf finds the state a setter use comes from", async () => {
  const r = await run(`const use = root.find("setOpen(true)").field("function"); return queryStateOf(use)?.keys[0].key;`, {
    "a.tsx": `import { useQueryState, parseAsBoolean } from "nuqs";\nexport function A() { const [open, setOpen] = useQueryState("open", parseAsBoolean); setOpen(true); return null; }\n`,
  });
  assert.equal(output(r), "open");
});

// ---- Bindings by import --------------------------------------------------------

test("nuqs's hooks are recognized through aliases and namespace imports; a local useQueryState is not nuqs's", async () => {
  const r = await run(`return findQueryStates(root).map((s) => s.keys[0]?.key);`, {
    "a.tsx": `import * as N from "nuqs";
import { useQueryState as useParam } from "nuqs";
function useQueryState(key) { return [key, () => {}]; }
export function A() {
  const [a] = N.useQueryState("a", N.parseAsInteger);
  const [b] = useParam("b");
  const [c] = useQueryState("c");
  return null;
}
`,
  });
  assert.deepEqual(output(r), ["a", "b"]);
});

// ---- Declarations and other uses ---------------------------------------------

test("findParsers lists consts holding parsers, custom ones with their functions", async () => {
  const r = await run(`return findParsers(root).map((p) => [p.name, p.exported, p.parser.type, p.parser.parseNode?.text() ?? null]);`, {
    "parsers.ts": `import { createParser, parseAsStringLiteral } from "nuqs/server";
import { parseQuery, serializeQuery } from "./query";
export const parseAsQuery = createParser({ parse: parseQuery, serialize: serializeQuery });
const tab = parseAsStringLiteral(["a", "b"]).withDefault("a");
const alias = tab;
`,
    "query.ts": `export const parseQuery = (v: string) => v;\nexport const serializeQuery = (v: string) => v;\n`,
  }, { on: "parsers.ts" });
  assert.deepEqual(output(r, "parsers.ts"), [["parseAsQuery", true, "custom", "parseQuery"], ["tab", false, "stringLiteral", null]]);
});

test("serializers and server caches give their keys", async () => {
  const r = await run(`return findKeyMapUses(root).map((u) => [u.kind, u.keys.map((k) => k.key + ":" + k.parser.type)]);`, {
    "a.ts": `import { createSerializer, createSearchParamsCache, parseAsInteger, parseAsString } from "nuqs/server";
const params = { page: parseAsInteger, q: parseAsString };
export const serialize = createSerializer(params);
export const cache = createSearchParamsCache({ ...params, sort: parseAsString });
`,
  });
  assert.deepEqual(output(r), [["serializer", ["page:integer", "q:string"]], ["cache", ["page:integer", "q:string", "sort:string"]]]);
});

test("loaders give their keys", async () => {
  const r = await run(`return findKeyMapUses(root).map((u) => [u.kind, u.keys.map((k) => k.key + ":" + k.parser.type)]);`, {
    "a.ts": `import { createLoader, parseAsInteger } from "nuqs/server";
export const loadSearchParams = createLoader({ page: parseAsInteger.withDefault(1) });
`,
  });
  assert.deepEqual(output(r), [["loader", ["page:integer"]]]);
});

test("findAdapters lists adapter elements by module", async () => {
  const r = await run(`return findAdapters(root).map((a) => [a.module, a.name]);`, {
    "layout.tsx": `import { NuqsAdapter } from "nuqs/adapters/next/app";\nexport default function L({ children }) { return <NuqsAdapter>{children}</NuqsAdapter>; }\n`,
  });
  assert.deepEqual(output(r), [["nuqs/adapters/next/app", "NuqsAdapter"]]);
});
