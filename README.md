# @jssg-models/nuqs

A [nuqs](https://nuqs.47ng.com) model for jssg codemods. It reads every URL query state an app keeps with nuqs as static data: each key, its URL name, its parser (type, literal values, array separator, custom functions), its default, its URL-update options, and every call of its setter. It supports nuqs 1 and 2, detected per file.

It is built on jssg's public APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/workflow`, `codemod/deps`), knows only nuqs, and recognizes nuqs's exports through their import binding (`import { useQueryState as useParam }`, `import * as N`, `require`), never by bare name. Because it reads `codemod/deps` for the version, call it inside a workflow step.

```ts
import { parse } from "codemod/ast-grep";
import { forEachFile, step } from "codemod/workflow";
import { nuqs } from "@jssg-models/nuqs";

export default async () => {
  await step("List search params", forEachFile("src/**/*.tsx", (file) => {
    const root = parse(file).root();
    const { findQueryStates, findSetterCalls } = nuqs();
    return findQueryStates(root).map((state) => ({
      keys: state.keys.map((k) => [k.urlKey, k.parser?.type, k.parser?.defaultValue]),
      setters: findSetterCalls(state).length,
    }));
  }));
};
```

```tsx
// In
const tabs = ["readme", "source"] as const;
const [tab, setTab] = useQueryState("tab", parseAsStringLiteral(tabs).withDefault("readme").withOptions({ history: "push" }));
setTab("source", { scroll: false });

// Read as
{ key: "tab", urlKey: "tab", parser: { type: "stringLiteral", literals: ["readme", "source"], defaultValue: "readme" }, options: { history: "push" } }
// and one setter call: { valueNode: "\"source\"", updater: false, clear: false, options: { scroll: false } }
```

## Shape

- `nuqs({ version? })` is called inside a step. `version` forces 1 or 2; otherwise each file's major comes from the nearest package.json that declares `nuqs` (the lockfile's installed version, or the range's minimum when the manifest has moved past it). Unknown options, unknown majors and files with no nuqs declaration throw.
- **Read helpers** return plain records `{ node, ...fields }`; node-valued fields end in `Node`.
- **Static where written, flagged where computed.** Keys, parsers, defaults and options are read through `const`s, imports across files, `as const`, spreads of known objects and `withDefault`/`withOptions` chains. Anything computed is reported, not guessed: a state with a computed key or key map has `dynamic: true`; a key whose parser a local function builds has `parser: null`; a default that isn't a literal keeps `defaultNode` with `defaultKnown: false`; options set to a variable are listed in `computed`, and `...spread`s in `spreadNodes`.
- **Edit helpers** return `CommitChange[]` and never commit.

## Read

| Helper | Returns |
| --- | --- |
| `findQueryStates(node)` | Every `useQueryState`/`useQueryStates` call: `kind` (`single`/`multiple`), `keys`, `dynamic`, `options` (the hook's), `urlKeys`, `valueNode`/`setterNode` (from `const [value, set] = …`) or `bindingNode`, and `keyParameterNode`/`keyParameterDefault` when a single key is a function parameter |
| `QueryKey` | `key`, `urlKey` (after `urlKeys`), `keyNode`, `parser`, `options` (the hook's under the parser's own) |
| `parserOf(expr)` | A `Parser`: `type` (`string`, `integer`, `float`, `boolean`, `timestamp`, `isoDateTime`, `isoDate`, `hex`, `index`, `json`, `stringLiteral`, `numberLiteral`, `stringEnum`, `array`, `nativeArray`, `custom`), `literals`, `item` and `separator`, `parseNode`/`serializeNode`/`eqNode`, `validatorNode`, `defaultNode`/`defaultKnown`/`defaultValue`, `options`; null when not readable |
| `queryStateOf(node)` | The query state a hook call is, or a setter/value use comes from |
| `findSetterCalls(state)` | Each setter call: `valueNode`, `updater` (a function of the previous value), `clear` (`null`), `patch` (a `useQueryStates` object's entries by key), `options` |
| `setterValueUsesOf(state)` | Setter uses that aren't calls (passed as a prop, listed in an array, returned) |
| `findValueReads(state)` | Uses of the value, with the key each reads (destructured keys included) |
| `findParsers(node)` | `const`s holding parsers: `name`, `exported`, `parser` |
| `findKeyMapUses(node)` | `createSerializer`, `createSearchParamsCache`, `createLoader` calls with their keys |
| `findAdapters(node)` | `<NuqsAdapter>` elements (2.x) and their `nuqs/adapters/*` module |
| `readOptions(expr)` / `staticValue(expr)` | An options object, and any literal value, read the same way |
| `apiOf(expr)`, `versionOf(node)`, `tableOf(node)` | The nuqs export an expression is; the file's major and what it supports |

## Edit (1.x → 2)

| Helper | Does |
| --- | --- |
| `migrateQueryTypes(node)` | `queryTypes.integer` → `parseAsInteger` (imported from `nuqs`), every member; throws on a member 2.x lacks |
| `migrateParsersImport(node)` | `nuqs/parsers` imports → `nuqs/server`, dropping `queryTypes` |

[`examples/nuqs-2.ts`](examples/nuqs-2.ts) runs both; `tests/example.test.ts` runs it.

## Limits

- A key passed in as a prop is reported with `keyParameterNode`; finding what callers pass needs a React model (the JSX attributes at each use), which this model leaves to the codemod.
- Key maps built by a function (`Object.fromEntries`, a loop, `{ [`${prefix}Users`]: … }` with a computed prefix) are `dynamic`.
- Adding or moving `<NuqsAdapter>` depends on the framework's root file, so there's no helper for it.

## Development

```sh
CODEMOD_BINARY=~/codemod/target/debug/codemod node --test "tests/**/*.test.ts"   # needs the engine/2.1 CLI
tsc -p tsconfig.json
```
