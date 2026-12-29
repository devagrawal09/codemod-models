import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("only packages that declare @tanstack/react-router are projects", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@tanstack/react-router": "^1.120.0" } }),
      "apps/admin/package.json": JSON.stringify({ name: "admin", dependencies: { "@tanstack/solid-router": "^1.130.0" } }),
    },
    "return tanstackReactRouter().projects.map((p) => [p.dir, p.adapter.name, p.packageName]);",
  );
  assert.deepEqual(run.output, [["apps/web", "react", "@tanstack/react-router"]]);
});

test("a route's components are read as React components, by the option that names them", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": `import { createFileRoute } from '@tanstack/react-router'
import { memo } from 'react'
import { Spinner } from '../ui/spinner'
export const Route = createFileRoute('/posts')({
  component: Posts,
  pendingComponent: Spinner,
  errorComponent: ({ error }) => <p>{error.message}</p>,
  loader: () => [],
})
const Posts = memo(function Posts() {
  return <ul />
})
`,
      "src/ui/spinner.tsx": `export function Spinner() {\n  return <i />\n}\n`,
    }),
    `${PARSE}
     const router = tanstackReactRouter();
     const [definition] = router.findRouteDefinitions(parseFile("src/routes/posts.tsx"));
     return router.routeComponents(definition).map((c) => [c.option, c.component?.name ?? null, c.component?.wrappers ?? null]);`,
  );
  assert.deepEqual(run.output, [
    ["component", "Posts", ["memo"]],
    ["pendingComponent", "Spinner", []],
    ["errorComponent", null, null],
  ]);
});

test("a new route file imports from @tanstack/react-router and starts with a component", async () => {
  const run = await inStep(app({}), `commitChanges(tanstackReactRouter().addRoute("/posts/"));`);
  assert.deepEqual(run.changes, {
    "src/routes/posts/index.tsx": `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/posts/')({
  component: RouteComponent,
})

function RouteComponent() {
  return <div>Hello "/posts/"!</div>
}
`,
  });
});

test("importStatement sorts the names it is given", async () => {
  const run = await inStep(app({}), `return [importStatement(["useNavigate", "Link", "Link"]), ADAPTER.packageName, tanstackReactRouter().packageName];`);
  assert.deepEqual(run.output, [`import { Link, useNavigate } from "@tanstack/react-router";`, "@tanstack/react-router", "@tanstack/react-router"]);
});
