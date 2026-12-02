# @codemod-models/nuqs-2

A [nuqs](https://nuqs.47ng.com) 2 model for jssg codemods. It reads every URL query state an app keeps with nuqs as static data: each key, its URL name, its parser (type, literal values, array separator, custom functions), its default, its URL-update options, and every call of its setter.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/workflow`, `codemod/deps`), knows only nuqs 2, and recognizes nuqs's exports from `nuqs`, `nuqs/server`, `nuqs/testing` and `nuqs/adapters/*` through their import binding (`import { useQueryState as useParam }`, `import * as N`, `require`), never by bare name. Because it reads `codemod/deps` for the version, call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { nuqs2 } from "@codemod-models/nuqs-2";

export default async () => {
  await step("List search params", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const { findQueryStates, findSetterCalls } = nuqs2();
    return findQueryStates(root).map((state) => ({
      keys: state.keys.map((k) => [k.urlKey, k.parser?.type ?? null, k.parser?.defaultValue ?? null]),
      setters: findSetterCalls(state).length,
    }));
  }));
};
```

```tsx
// In
const [page, setPage] = useQueryState("page", parseAsInteger.withDefault(1));
const [filters] = useQueryStates({ q: parseAsString.withDefault("") }, { urlKeys: { q: "query" } });
setPage(2);
setPage(null);

// Read as
[{ keys: [["page", "integer", 1]], setters: 2 }, { keys: [["query", "string", ""]], setters: 0 }]
```

[`examples/nuqs-2.ts`](examples/nuqs-2.ts) is the workflow above; `tests/example.test.ts` runs it.

```tsx
// In
const tabs = ["readme", "source"] as const;
const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(tabs).withDefault("readme").withOptions({ history: "push" }));
setTab("source", { scroll: false });

// findQueryStates(root)[0].keys[0]
{ key: "tab", urlKey: "tab", parser: { type: "stringLiteral", literals: ["readme", "source"], defaultValue: "readme" }, options: { history: "push" } }
// findSetterCalls(state)
[{ valueNode: "\"source\"", updater: false, clear: false, options: { scroll: false } }]
```

## Shape

- `nuqs2({ checkVersion? })` is called inside a step. Each helper checks the file it is given: the nearest package.json at or above it that declares `nuqs` must be on nuqs 2 (the lockfile's installed version, or the range's minimum when the manifest has moved past it). A file on another major, or with no nuqs declaration, throws with the file's path. `checkVersion: false` skips the check. Unknown options throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Static where written, flagged where computed.** Keys, parsers, defaults and options are read through `const`s, imports across files, `as const`, spreads of known objects and `withDefault`/`withOptions` chains. Anything computed is reported, not guessed: a state with a computed key or key map has `dynamic: true`; a key whose parser a local function builds has `parser: null`; a default that isn't a literal keeps `defaultNode` with `defaultKnown: false`; options set to a variable are listed in `computed`, and `...spread`s in `spreadNodes`.

## Read

| Helper | Returns |
| --- | --- |
| `findQueryStates(node)` | Every `useQueryState`/`useQueryStates` call: `kind` (`single`/`multiple`), `keys`, `dynamic`, `options` (the hook's), `urlKeys`, `valueNode`/`setterNode` (from `const [value, set] = …`) or `bindingNode`, and `keyParameterNode`/`keyParameterDefault` when a single key is a function parameter |
| `QueryKey` | `key`, `urlKey` (after `urlKeys`), `keyNode`, `parser`, `options` (the hook's under the parser's own) |
| `parserOf(expr)` | A `Parser`, from `parseAs*` or `createParser`: `type` (`string`, `integer`, `float`, `boolean`, `timestamp`, `isoDateTime`, `isoDate`, `hex`, `index`, `json`, `stringLiteral`, `numberLiteral`, `stringEnum`, `array`, `nativeArray`, `custom`), `literals`, `item` and `separator`, `parseNode`/`serializeNode`/`eqNode`, `validatorNode`, `defaultNode`/`defaultKnown`/`defaultValue`, `options`; null when not readable |
| `queryStateOf(node)` | The query state a hook call is, or a setter/value use comes from |
| `findSetterCalls(state)` | Each setter call: `valueNode`, `updater` (a function of the previous value), `clear` (`null`), `patch` (a `useQueryStates` object's entries by key), `options` |
| `setterValueUsesOf(state)` | Setter uses that aren't calls (passed as a prop, listed in an array, returned) |
| `findValueReads(state)` | Uses of the value, with the key each reads (destructured keys included) |
| `findParsers(node)` | `const`s holding parsers: `name`, `exported`, `parser` |
| `findKeyMapUses(node)` | `createSerializer` (`kind: "serializer"`), `createSearchParamsCache` (`kind: "cache"`) and `createLoader` (`kind: "loader"`) calls with their keys |
| `findAdapters(node)` | `<NuqsAdapter>` elements and their `nuqs/adapters/*` module |
| `readOptions(expr)` / `staticValue(expr)` | An options object (`history`, `shallow`, `scroll`, `throttleMs`, `clearOnDefault`, and `limitUrlUpdates` as `{ method: "throttle" | "debounce", timeMs }`; `startTransition` is always `computed`), and any literal value, read the same way |
| `apiOf(expr)` | The nuqs export an expression refers to (`{ module, name }`), or null |

## Limits

- A key passed in as a prop is reported with `keyParameterNode`; finding what callers pass needs a React model (the JSX attributes at each use), which this model leaves to the codemod.
- Key maps built by a function (`Object.fromEntries`, a loop, `{ [`${prefix}Users`]: … }` with a computed prefix) are `dynamic`.
- Adding or moving `<NuqsAdapter>` depends on the framework's root file, so there's no helper for it.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```
