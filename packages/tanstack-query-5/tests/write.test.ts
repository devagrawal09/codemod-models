import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

test("setOption adds an option on its own line in a multiline options object", async () => {
  const run = await inStep(
    app({
      "src/T.tsx": `import { useQuery } from '@tanstack/react-query'
export const T = () => useQuery({
  queryKey: ['todos'],
  queryFn: getTodos,
})
`,
    }),
    `const { findQueries, setOption } = tanstackQuery();
     commitChanges(setOption(findQueries(parseFile("src/T.tsx"))[0], "staleTime", "60_000"));`,
  );
  assert.equal(
    run.changes["src/T.tsx"],
    `import { useQuery } from '@tanstack/react-query'
export const T = () => useQuery({
  queryKey: ['todos'],
  queryFn: getTodos,
  staleTime: 60_000,
})
`,
  );
});

test("setOption on a query whose options come from queryOptions() throws, naming where they are", async () => {
  const error = await stepError(
    app({
      "src/q.ts": `import { queryOptions } from '@tanstack/react-query'\nexport const todos = queryOptions({ queryKey: ['todos'], queryFn: getTodos })\n`,
      "src/T.tsx": `import { useQuery } from '@tanstack/react-query'\nimport { todos } from './q'\nexport const T = () => useQuery(todos)\n`,
    }),
    `const { findQueries, setOption } = tanstackQuery();
     setOption(findQueries(parseFile("src/T.tsx"))[0], "staleTime", "0");`,
  );
  assert.match(error, /the useQuery\(\) at src\/T\.tsx:3 has no inline options object; its options come from src\/q\.ts:2/);
});

test("renameQueryKey renames a key prefix in queries, client calls and the key factory they are built from", async () => {
  const run = await inStep(
    app({
      "src/keys.ts": `export const todoKeys = {
  all: ['todos'] as const,
  detail: (id: string) => [...todoKeys.all, 'detail', id] as const,
}
`,
      "src/Todo.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
import { todoKeys } from './keys'
export function Todo({ id }) {
  const qc = useQueryClient()
  useQuery({ queryKey: todoKeys.detail(id), queryFn: () => get(id) })
  useQuery({ queryKey: ["todos", "count"], queryFn: count })
  return () => qc.invalidateQueries({ queryKey: todoKeys.all })
}
`,
      "src/loader.ts": `import type { QueryClient } from '@tanstack/react-query'
export const loader = ({ context }) => context.queryClient.removeQueries({ queryKey: ['todos'] })
`,
    }),
    `commitChanges(tanstackQuery().renameQueryKey(["todos"], ["tasks"]));`,
  );
  assert.deepEqual(run.changes, {
    "src/keys.ts": `export const todoKeys = {
  all: ['tasks'] as const,
  detail: (id: string) => [...todoKeys.all, 'detail', id] as const,
}
`,
    "src/Todo.tsx": `import { useQuery, useQueryClient } from '@tanstack/react-query'
import { todoKeys } from './keys'
export function Todo({ id }) {
  const qc = useQueryClient()
  useQuery({ queryKey: todoKeys.detail(id), queryFn: () => get(id) })
  useQuery({ queryKey: ["tasks", "count"], queryFn: count })
  return () => qc.invalidateQueries({ queryKey: todoKeys.all })
}
`,
    "src/loader.ts": `import type { QueryClient } from '@tanstack/react-query'
export const loader = ({ context }) => context.queryClient.removeQueries({ queryKey: ['tasks'] })
`,
  });
});

const UNSURE = app({
  "src/T.tsx": `import { useQuery } from '@tanstack/react-query'
export function T({ scope }) {
  useQuery({ queryKey: ['todos'], queryFn })
  useQuery({ queryKey: [scope, 'list'], queryFn })
}
`,
});

test("renameQueryKey throws on keys a dynamic part leaves unsure, naming them", async () => {
  const error = await stepError(UNSURE, `tanstackQuery().renameQueryKey(["todos"], ["tasks"]);`);
  assert.match(error, /1 key\(s\) may or may not start with \["todos"\]: src\/T\.tsx:4 \[<dynamic>, "list"\]\. Pass \{ unsure: "skip" \}/);
});

test("renameQueryKey with { unsure: 'skip' } leaves unsure keys alone", async () => {
  const run = await inStep(UNSURE, `commitChanges(tanstackQuery().renameQueryKey(["todos"], ["tasks"], { unsure: "skip" }));`);
  assert.match(run.changes["src/T.tsx"]!, /queryKey: \['tasks'\]/);
  assert.match(run.changes["src/T.tsx"]!, /queryKey: \[scope, 'list'\]/);
});

test("renameQueryKey to a longer prefix rewrites parts written together, and throws where a factory spreads them in", async () => {
  const run = await inStep(
    app({ "src/T.tsx": `import { useQuery } from '@tanstack/react-query'\nexport const T = () => useQuery({ queryKey: ['todos', 1], queryFn })\n` }),
    `commitChanges(tanstackQuery().renameQueryKey(["todos"], ["app", "todos"]));`,
  );
  assert.equal(run.changes["src/T.tsx"], `import { useQuery } from '@tanstack/react-query'\nexport const T = () => useQuery({ queryKey: ['app', 'todos', 1], queryFn })\n`);
  const error = await stepError(
    app({
      "src/T.tsx": `import { useQuery } from '@tanstack/react-query'
const base = ['todos'] as const
export const T = () => useQuery({ queryKey: [...base, 'list'], queryFn })
`,
    }),
    `tanstackQuery().renameQueryKey(["todos", "list"], ["tasks"]);`,
  );
  assert.match(error, /the key at src\/T\.tsx:3 builds its first 2 parts in more than one place/);
});

test("toQueryOptions moves inline options into queryOptions(), with the component's names as parameters", async () => {
  const run = await inStep(
    app({
      "src/Todo.tsx": `import { useQuery } from '@tanstack/react-query'

export function Todo({ id }) {
  const { data } = useQuery({ queryKey: ['todos', id], queryFn: () => getTodo(id) })
  return data
}
`,
    }),
    `const { findQueries, toQueryOptions } = tanstackQuery();
     commitChanges(toQueryOptions(findQueries(parseFile("src/Todo.tsx"))[0], "todoOptions", { exported: true }));`,
  );
  assert.equal(
    run.changes["src/Todo.tsx"],
    `import { useQuery, queryOptions } from '@tanstack/react-query'

export const todoOptions = (id) => queryOptions({ queryKey: ['todos', id], queryFn: () => getTodo(id) })

export function Todo({ id }) {
  const { data } = useQuery(todoOptions(id))
  return data
}
`,
  );
});

test("toQueryOptions keeps a Solid getter, returning the options from it", async () => {
  const run = await inStep(
    app(
      { "src/todo.ts": `import { useQuery } from '@tanstack/solid-query'\n\nexport const todo = (id) => useQuery(() => ({ queryKey: ['todos', id()], queryFn: fetchTodos }))\n` },
      { "@tanstack/solid-query": "^5.90.0" },
    ),
    `const { findQueries, toQueryOptions } = tanstackQuery();
     commitChanges(toQueryOptions(findQueries(parseFile("src/todo.ts"))[0], "todoOptions"));`,
  );
  assert.equal(
    run.changes["src/todo.ts"],
    `import { useQuery, queryOptions } from '@tanstack/solid-query'\n\nconst todoOptions = (id) => queryOptions({ queryKey: ['todos', id()], queryFn: fetchTodos })\n\nexport const todo = (id) => useQuery(() => todoOptions(id))\n`,
  );
});
