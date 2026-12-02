# @codemod-models/tanstack-query-4

A JSSG model of [TanStack Query](https://tanstack.com/query/v4) 4: queries, mutations, query
clients, client calls and query keys (followed through key factories and constants, across
files), in both ways Query 4 takes them: one options object, or positional arguments with the key
first. Its edits set options, rename keys, rewrite positional calls as one options object and pull
inline options into `queryOptions()`. Built only on public jssg APIs (`codemod/ast-grep`,
`codemod/ast-edit`, `codemod/files`, `codemod/deps`).

It covers TanStack Query **4.x** on `@tanstack/react-query`, `@tanstack/solid-query`,
`@tanstack/vue-query`, `@tanstack/svelte-query` and `@tanstack/query-core`. The major is read from
each package's manifest; another major throws unless you pass `{ checkVersion: false }`.

## A codemod that uses it

[`examples/rename-query-key`](examples/rename-query-key) renames a query key prefix everywhere:

```ts
import { commitChanges, step } from "codemod/workflow";
import { tanstackQuery } from "@codemod-models/tanstack-query-4";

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
useQuery(['todos', 'count'], count)
queryClient.invalidateQueries(todoKeys.all)
```

After: the factory's `all` becomes `['tasks']` (once, though three keys are built from it), and
the positional `['todos', 'count']` becomes `['tasks', 'count']`. Calls that use the factory don't
change.

## Using the model

Call `tanstackQuery()` inside a step (a function step or a `forEachFile` callback) and destructure
what you need.

```ts
const { findQueries, findMutations, toOptionsForm } = tanstackQuery();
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
| `queryApiOf(node)` | The Query export a callee names (`useQuery`, `createQuery`...), or `null`. |
| `findQueries(node)` | `Query[]`: `useQuery`/`createQuery`, their infinite forms, the suspense and prefetch hooks and `queryOptions()` of React Query's late 4.x releases, each `useQueries` entry and the client methods that take query options (`fetchQuery`, `prefetchQuery`, `ensureQueryData`...). `{ node, api, kind, form, argumentNode, optionsNode, getterNode, sourceNode, queryKeyNode, queryFnNode, key, resultNode }`. |
| `queryOf(node)` | The query a node is in. |
| `optionsSourceOf(node)` | The `queryOptions()` call an options argument comes from: a `const`, or a call of a function that returns one, across files. |
| `findMutations(node)` | `useMutation`/`createMutation` and `mutationOptions()`, in either form, with key, function and callbacks. |
| `findQueryClients(node)`, `queryClientOf(node)` | `new QueryClient()` and `useQueryClient()` results. |
| `findClientCalls(node, { unresolved? })` | Calls of `QueryClient` methods that take filters or a key (`invalidateQueries`, `setQueryData`...), with their key and `exact`, whether the key comes first (`invalidateQueries(['todos'], { exact: true })`) or in the filters. On clients the model can follow; `unresolved: true` adds calls on any receiver. |
| `findKeys(node)` | Every key used in queries, mutations and client calls, with what it belongs to. |
| `findKeysMatching(node, prefix, { exact? })` | `{ matching, unsure }`: keys that start with `prefix`, and keys a dynamic part leaves undecided. |

`form` is `options` for `useQuery({ queryKey, queryFn })` and `positional` for
`useQuery(key, fn?, options?)`. In the positional form, `optionsNode` is the trailing options
object, if there is one. Solid's key accessors (`() => ['todos', id()]`) are read as the key they
return.

A `QueryKey` is `{ node, parts, complete }`. Each part is a string, number, boolean, `null`, object
or `dynamic` value with its node, and `shared` when it lives in a factory or `const` other keys use
too. `queryKeyOf(node)`, `keyMatches(key, prefix)` and `describeKey(key)` are exported on their own.

### Edit helpers

Each returns `CommitChange[]` for `commitChanges()`, and throws with the file, line and reason when
it can't do the job safely.

| Helper | Does |
| --- | --- |
| `setOption(target, name, code)`, `removeOption`, `renameOption` | Edit one option of a query or mutation written inline. A positional call with no options object gets one as its last argument. Options that come from `queryOptions()` elsewhere throw, naming where they are (edit that call instead). |
| `toOptionsForm(target)` | Rewrites a positional query or mutation as one options object, keeping a multiline layout. |
| `renameQueryKey(from, to, { unsure?, in? })` | Renames a key prefix in every file that imports Query (or only inside `in`), editing each factory or `const` once. A longer or shorter prefix works when its parts are written together in one array. Keys a dynamic part leaves unsure throw, or are left alone with `{ unsure: "skip" }`. |
| `toQueryOptions(query, name, { exported? })` | Moves a hook's inline options into `const name = queryOptions({...})` above the statement it is in, with names from the component as parameters (`todoOptions(id)`). React only, since only `@tanstack/react-query` exports `queryOptions()` in 4.x; a positional call throws until `toOptionsForm` has run in an earlier step. |

```tsx
// Before
useQuery(['todos', id], () => getTodo(id), {
  staleTime: 1000,
})
useMutation(addTodo, { onSuccess: refresh })
// After toOptionsForm
useQuery({
  queryKey: ['todos', id],
  queryFn: () => getTodo(id),
  staleTime: 1000,
})
useMutation({ mutationFn: addTodo, onSuccess: refresh })
```

## Limits

- `toQueryOptions` doesn't check that the app's React Query release exports `queryOptions()`; the
  late 4.x releases do (4.44 has it).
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
