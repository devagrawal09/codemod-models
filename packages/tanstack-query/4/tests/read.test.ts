import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const KEY = `const key = (k) => k && [k.parts.map((p) => p.kind === "dynamic" ? "<" + p.node.text() + ">" : p.value), k.complete];`;

test("queries are found through each adapter's hooks, aliases and namespace imports, with their form, key and result", async () => {
  const run = await inStep(
    app(
      {
        "src/Todos.tsx": `import { useQuery as useQ } from '@tanstack/react-query'
import * as rq from '@tanstack/react-query'
export function Todos({ id }) {
  const { data } = useQ({ queryKey: ['todos', id], queryFn: () => fetchTodo(id) })
  const feed = rq.useInfiniteQuery(['feed'], fetchPage, { getNextPageParam: (p) => p.next })
}
`,
        "src/solid.ts": `import { createQuery } from '@tanstack/solid-query'
export const todo = (id) => createQuery(() => ['todos', id()], fetchTodo)
export const all = () => createQuery({ queryKey: () => ['todos'], queryFn: fetchTodos })
`,
      },
      { "@tanstack/react-query": "^4.44.0", "@tanstack/solid-query": "^4.44.0" },
    ),
    `${KEY}
     const { findQueries } = tanstackQuery();
     return ["src/Todos.tsx", "src/solid.ts"].flatMap((f) => findQueries(parseFile(f)).map((q) => [q.api, q.form, key(q.key), q.resultNode?.text() ?? null]));`,
  );
  assert.deepEqual(run.output, [
    ["useQuery", "options", [["todos", "<id>"], true], "{ data }"],
    ["useInfiniteQuery", "positional", [["feed"], true], "feed"],
    ["createQuery", "positional", [["todos", "<id()>"], true], null],
    ["createQuery", "options", [["todos"], true], null],
  ]);
});

test("a positional call's key, function and options are read from their places", async () => {
  const run = await inStep(
    app({
      "src/T.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function T() {
  useQuery(['a'], fetchA, { staleTime: 1 })
  useQuery(['b'], { queryFn: fetchB })
  useQuery(['c'])
  useQueryClient().fetchQuery(['d'], fetchD)
}
`,
    }),
    `return tanstackQuery().findQueries(parseFile("src/T.tsx")).map((q) => [q.queryKeyNode.text(), q.queryFnNode?.text() ?? null, q.optionsNode?.text() ?? null]);`,
  );
  assert.deepEqual(run.output, [
    ["['a']", "fetchA", "{ staleTime: 1 }"],
    ["['b']", "fetchB", "{ queryFn: fetchB }"],
    ["['c']", null, null],
    ["['d']", "fetchD", null],
  ]);
});

test("keys built by a key factory in another file resolve to their parts, which are marked shared", async () => {
  const run = await inStep(
    app({
      "src/keys.ts": `export const todoKeys = {
  all: ['todos'] as const,
  detail: (id: string) => [...todoKeys.all, 'detail', id] as const,
}
`,
      "src/Todo.tsx": `import { useQuery } from '@tanstack/react-query'
import { todoKeys } from './keys'
export const Todo = ({ id }) => useQuery({ queryKey: todoKeys.detail(id), queryFn: () => get(id) })
`,
    }),
    `const [q] = tanstackQuery().findQueries(parseFile("src/Todo.tsx"));
     return [q.key.complete, q.key.parts.map((p) => [p.kind, p.value ?? p.node.text(), p.shared, p.node.getRoot().relativeFilename()])];`,
  );
  assert.deepEqual(run.output, [
    true,
    [
      ["string", "todos", true, "src/keys.ts"],
      ["string", "detail", true, "src/keys.ts"],
      ["dynamic", "id", true, "src/keys.ts"],
    ],
  ]);
});

test("a query whose options come from queryOptions() records that call and takes its key from it", async () => {
  const run = await inStep(
    app({
      "src/queries.ts": `import { queryOptions } from '@tanstack/react-query'
export const todoOptions = (id: string) => queryOptions({ queryKey: ['todos', id], queryFn: () => get(id) })
`,
      "src/Todo.tsx": `import { useQuery } from '@tanstack/react-query'
import { todoOptions } from './queries'
export const Todo = ({ id }) => useQuery(todoOptions(id))
`,
    }),
    `const [q] = tanstackQuery().findQueries(parseFile("src/Todo.tsx"));
     return [q.optionsNode, q.sourceNode.getRoot().relativeFilename(), q.sourceNode.text().slice(0, 12), q.key.parts.map((p) => p.value ?? "<dynamic>")];`,
  );
  assert.deepEqual(run.output, [null, "src/queries.ts", "queryOptions", ["todos", "<dynamic>"]]);
});

test("each useQueries entry is a query, written inline or returned by a map callback", async () => {
  const run = await inStep(
    app({
      "src/Many.tsx": `import { useQueries } from '@tanstack/react-query'
export function Many({ ids }) {
  useQueries({ queries: [{ queryKey: ['user'], queryFn: getUser }] })
  useQueries({ queries: ids.map((id) => ({ queryKey: ['post', id], queryFn: () => getPost(id) })) })
}
`,
    }),
    `return tanstackQuery().findQueries(parseFile("src/Many.tsx")).map((q) => [q.kind, q.key.parts.map((p) => p.value ?? "<dynamic>")]);`,
  );
  assert.deepEqual(run.output, [["queries-entry", ["user"]], ["queries-entry", ["post", "<dynamic>"]]]);
});

test("client calls are found on clients that resolve, with filters that put the key first, and on any receiver when asked", async () => {
  const run = await inStep(
    app({
      "src/client.ts": `import { QueryClient } from '@tanstack/react-query'
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 1000 } } })
`,
      "src/actions.ts": `import { useQueryClient } from '@tanstack/react-query'
import { queryClient } from './client'
export function useRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries(['todos'], { exact: true })
}
export const seed = () => queryClient.setQueryData(['todos', 1], {})
export const loader = ({ context }) => context.queryClient.ensureQueryData({ queryKey: ['todos'], queryFn: getTodos })
`,
    }),
    `const { findClientCalls } = tanstackQuery();
     const root = parseFile("src/actions.ts");
     const row = (c) => [c.method, c.client?.kind ?? null, c.key.parts.map((p) => p.value), c.exact];
     return [findClientCalls(root).map(row), findClientCalls(root, { unresolved: true }).length];`,
  );
  assert.deepEqual(run.output, [
    [
      ["invalidateQueries", "hook", ["todos"], true],
      ["setQueryData", "new", ["todos", 1], false],
    ],
    3,
  ]);
});

test("mutations record their key, function and callbacks, in each form", async () => {
  const run = await inStep(
    app({
      "src/Add.tsx": `import { useMutation } from '@tanstack/react-query'
export const a = () => useMutation({ mutationKey: ['addTodo'], mutationFn: addTodo, onSuccess: () => refresh() })
export const b = () => useMutation(addTodo, { onError: report })
export const c = () => useMutation(['addTodo'], addTodo)
`,
    }),
    `return tanstackQuery().findMutations(parseFile("src/Add.tsx")).map((m) => [m.form, m.mutationKeyNode?.text() ?? null, m.mutationFnNode.text(), Object.keys(m.callbacks)]);`,
  );
  assert.deepEqual(run.output, [
    ["options", "['addTodo']", "addTodo", ["onSuccess"]],
    ["positional", null, "addTodo", ["onError"]],
    ["positional", "['addTodo']", "addTodo", []],
  ]);
});

test("findKeysMatching splits keys that start with a prefix from those a dynamic part leaves unsure", async () => {
  const run = await inStep(
    app({
      "src/T.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
export function T({ scope, id }) {
  useQuery({ queryKey: ['todos', id], queryFn })
  useQuery({ queryKey: [scope, 'todos'], queryFn })
  useQuery({ queryKey: ['users'], queryFn })
  useQueryClient().invalidateQueries({ queryKey: ['todos'] })
}
`,
    }),
    `const { matching, unsure } = tanstackQuery().findKeysMatching(parseFile("src/T.tsx"), ["todos"]);
     return [matching.map((u) => u.key.node.text()), unsure.map((u) => u.key.node.text())];`,
  );
  assert.deepEqual(run.output, [["['todos', id]", "['todos']"], ["[scope, 'todos']"]]);
});
