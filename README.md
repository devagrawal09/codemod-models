# @codemod-models/tanstack-query-5

A JSSG model of [TanStack Query](https://tanstack.com/query) 5: queries, mutations, query clients,
client calls and query keys (followed through key factories and constants, across files), plus
edits that set options, rename keys and pull inline options into `queryOptions()`. Built only on
public jssg APIs (`codemod/ast-grep`, `codemod/ast-edit`, `codemod/files`, `codemod/deps`).

It covers TanStack Query **5.x** on `@tanstack/react-query`, `@tanstack/solid-query`,
`@tanstack/vue-query`, `@tanstack/svelte-query`, `@tanstack/angular-query-experimental` and
`@tanstack/query-core`. The major is read from each package's manifest; another major throws
unless you pass `{ checkVersion: false }`.

## A codemod that uses it

[`examples/rename-query-key`](examples/rename-query-key) renames a query key prefix everywhere:

```ts
import { commitChanges, step } from "codemod/workflow";
import { tanstackQuery } from "@codemod-models/tanstack-query-5";

export default async function main({ params }) {
  await step("Rename the key", () => {
    const unsure = params.unsure === "throw" ? "throw" : "skip";
    commitChanges(tanstackQuery().renameQueryKey(JSON.parse(params.from), JSON.parse(params.to), { unsure }));
  });
}
```

```sh
codemod run ./examples/rename-query-key --param from='["todos"]' --param to='["tasks"]'
```

Before:

```ts
// src/keys.ts
export const todoKeys = {
  all: ['todos'] as const,
  detail: (id: string) => [...todoKeys.all, 'detail', id] as const,
}
// src/Todo.tsx
useQuery({ queryKey: todoKeys.detail(id), queryFn: () => getTodo(id) })
useQuery({ queryKey: ['todos', 'count'], queryFn: count })
queryClient.invalidateQueries({ queryKey: todoKeys.all })
```

After: the factory's `all` becomes `['tasks']` (once, though three keys are built from it), and
the inline `['todos', 'count']` becomes `['tasks', 'count']`. Calls that use the factory don't
change.

## Using the model

Call `tanstackQuery()` inside a step (a function step or a `forEachFile` callback) and destructure
what you need.

```ts
const { findQueries, findClientCalls, setOption } = tanstackQuery();
```

| Option | Meaning |
| --- | --- |
| `checkVersion` | `false` reads a package whose manifest declares another major. |

Query APIs are recognized through their import binding only: aliases, namespace imports and
re-exports through workspace barrels count; a local function named `useQuery` does not.

### Read helpers

| Helper | Returns |
| --- | --- |
| `projects` | Each package that declares an adapter or the core: `{ dir, adapter, packageName, version, major }`. JSON. |
| `projectOf(node)` | The project a node's file belongs to. |
| `queryApiOf(node)` | The Query export a callee names (`useQuery`, `queryOptions`...), or `null`. |
| `findQueries(node)` | `Query[]`: `useQuery`/`createQuery`/`injectQuery`, suspense, infinite and prefetch hooks, `queryOptions()`, each `useQueries` entry and the client methods that take query options (`fetchQuery`, `prefetchQuery`, `ensureQueryData`...). `{ node, api, kind, argumentNode, optionsNode, getterNode, sourceNode, queryKeyNode, queryFnNode, key, resultNode }`. |
| `queryOf(node)` | The query a node is in. |
| `optionsSourceOf(node)` | The `queryOptions()` call an options argument comes from: a `const`, or a call of a function that returns one, across files. |
| `findMutations(node)` | `useMutation`/`createMutation`/`injectMutation` and `mutationOptions()`, with key, function and callbacks. |
| `findQueryClients(node)`, `queryClientOf(node)` | `new QueryClient()`, `useQueryClient()` and `injectQueryClient()` results. |
| `findClientCalls(node, { unresolved? })` | Calls of `QueryClient` methods that take filters or a key (`invalidateQueries`, `setQueryData`...), with their key and `exact`. On clients the model can follow; `unresolved: true` adds calls on any receiver. |
| `findKeys(node)` | Every key used in queries, mutations and client calls, with what it belongs to. |
| `findKeysMatching(node, prefix, { exact? })` | `{ matching, unsure }`: keys that start with `prefix`, and keys a dynamic part leaves undecided. |

A `QueryKey` is `{ node, parts, complete }`. Each part is a string, number, boolean, `null`, object
or `dynamic` value with its node, and `shared` when it lives in a factory or `const` other keys use
too. `queryKeyOf(node)`, `keyMatches(key, prefix)` and `describeKey(key)` are exported on their own.

### Edit helpers

Each returns `CommitChange[]` for `commitChanges()`, and throws with the file, line and reason when
it can't do the job safely.

| Helper | Does |
| --- | --- |
| `setOption(query, name, code)`, `removeOption`, `renameOption` | Edit one option of a query or mutation written inline. Options that come from `queryOptions()` elsewhere throw, naming where they are (edit that call instead). |
| `renameQueryKey(from, to, { unsure?, in? })` | Renames a key prefix in every file that imports Query (or only inside `in`), editing each factory or `const` once. A longer or shorter prefix works when its parts are written together in one array. Keys a dynamic part leaves unsure throw, or are left alone with `{ unsure: "skip" }`. |
| `toQueryOptions(query, name, { exported? })` | Moves a hook's inline options into `const name = queryOptions({...})` above the statement it is in. Names from the component become parameters (`todoOptions(id)`); a Solid or Angular getter keeps returning the options. |

```tsx
// Before
export function Todo({ id }) {
  const { data } = useQuery({ queryKey: ['todos', id], queryFn: () => getTodo(id) })
}
// After toQueryOptions(query, "todoOptions", { exported: true })
export const todoOptions = (id) => queryOptions({ queryKey: ['todos', id], queryFn: () => getTodo(id) })

export function Todo({ id }) {
  const { data } = useQuery(todoOptions(id))
}
```

## Limits

- Vue single-file components (`.vue`) and Svelte files aren't parsed; queries in `<script>` blocks
  there aren't found.
- A client reached through a router context, a parameter or `this` isn't followed, so its calls
  show up only with `{ unresolved: true }` (and `renameQueryKey` includes them).
- Keys built at runtime (`[...scope, 'list']` where `scope` is a parameter) are `dynamic`; key
  renames report them as unsure.

See [GAPS.md](GAPS.md) for the jssg gaps behind these.

## Development

```sh
CODEMOD_BINARY=/path/to/codemod npm test
npm run typecheck
```
