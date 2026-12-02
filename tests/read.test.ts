import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const KEY = `const key = (k) => k && [k.parts.map((p) => p.kind === "dynamic" ? "<" + p.node.text() + ">" : p.value), k.complete];`;

test("queries are found through each adapter's hooks, aliases and namespace imports, with their key and result", async () => {
  const run = await inStep(
    app({
      "src/Todos.tsx": `import { useQuery as useQ, useSuspenseQuery } from '@tanstack/react-query'
import * as rq from '@tanstack/react-query'
export function Todos({ id }) {
  const { data } = useQ({ queryKey: ['todos', id], queryFn: () => fetchTodo(id) })
  const all = useSuspenseQuery({ queryKey: ['todos'], queryFn: fetchTodos })
  const infinite = rq.useInfiniteQuery({ queryKey: ['feed'], queryFn: fetchPage, initialPageParam: 0, getNextPageParam: (p) => p.next })
}
`,
      "src/solid.ts": `import { useQuery } from '@tanstack/solid-query'
export const todo = (id) => useQuery(() => ({ queryKey: ['todos', id()], queryFn: fetchTodos }))
`,
    }),
    `${KEY}
     const { findQueries } = tanstackQuery();
     return ["src/Todos.tsx", "src/solid.ts"].flatMap((f) => findQueries(parseFile(f)).map((q) => [q.api, q.kind, key(q.key), q.resultNode?.text() ?? null, !!q.getterNode]));`,
  );
  assert.deepEqual(run.output, [
    ["useQuery", "query", [["todos", "<id>"], true], "{ data }", false],
    ["useSuspenseQuery", "suspense", [["todos"], true], "all", false],
    ["useInfiniteQuery", "infinite", [["feed"], true], "infinite", false],
    ["useQuery", "query", [["todos", "<id()>"], true], null, true],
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

test("client calls are found on clients that resolve, and on any receiver when asked for unresolved ones", async () => {
  const run = await inStep(
    app({
      "src/client.ts": `import { QueryClient } from '@tanstack/react-query'
export const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: 1000 } } })
`,
      "src/actions.ts": `import { useQueryClient } from '@tanstack/react-query'
import { queryClient } from './client'
export function useRefresh() {
  const qc = useQueryClient()
  return () => qc.invalidateQueries({ queryKey: ['todos'], exact: true })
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

test("mutations record their key, function and callbacks", async () => {
  const run = await inStep(
    app({
      "src/Add.tsx": `import { useMutation } from '@tanstack/react-query'
export const useAdd = () => useMutation({ mutationKey: ['addTodo'], mutationFn: addTodo, onSuccess: () => refresh(), onError: report })
`,
    }),
    `const [m] = tanstackQuery().findMutations(parseFile("src/Add.tsx"));
     return [m.kind, m.mutationKeyNode.text(), m.mutationFnNode.text(), Object.keys(m.callbacks)];`,
  );
  assert.deepEqual(run.output, ["mutation", "['addTodo']", "addTodo", ["onSuccess", "onError"]]);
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
