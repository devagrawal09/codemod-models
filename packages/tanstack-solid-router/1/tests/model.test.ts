import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

test("only packages that declare @tanstack/solid-router are projects", async () => {
  const run = await inStep(
    {
      "package.json": JSON.stringify({ name: "root", private: true }),
      "apps/web/package.json": JSON.stringify({ name: "web", dependencies: { "@tanstack/react-router": "^1.120.0" } }),
      "apps/admin/package.json": JSON.stringify({ name: "admin", dependencies: { "@tanstack/solid-router": "^1.130.0" } }),
    },
    "return tanstackSolidRouter().projects.map((p) => [p.dir, p.adapter.name, p.packageName]);",
  );
  assert.deepEqual(run.output, [["apps/admin", "solid", "@tanstack/solid-router"]]);
});

test("navigations are found through imports from @tanstack/solid-router", async () => {
  const run = await inStep(
    app({
      "src/Nav.tsx": `import { Link, Navigate, redirect, useNavigate } from '@tanstack/solid-router'
import { Link as Local } from './ui/link'
export function Nav() {
  const navigate = useNavigate()
  const open = () => navigate({ to: '/posts/$postId', params: { postId: '1' } })
  return <>
    <Link to="/posts">Posts</Link>
    <Navigate to="/home" />
    <Local to="/not-the-router" />
    <button onClick={open}>Open</button>
  </>
}
export const guard = () => { throw redirect({ to: '/login' }) }
`,
      "src/ui/link.tsx": `export function Link(props: any) { return <a {...props} /> }\n`,
    }),
    `${PARSE}
     return tanstackSolidRouter().findNavigations(parseFile("src/Nav.tsx")).map((n) => [n.kind, n.to]);`,
  );
  assert.deepEqual(run.output, [
    ["navigate", "/posts/$postId"],
    ["link", "/posts"],
    ["navigate-component", "/home"],
    ["redirect", "/login"],
  ]);
});

test("a route read comes with the calls of the accessor the hook returned", async () => {
  const run = await inStep(
    app({
      "src/components/Post.tsx": `import { useParams, useSearch } from '@tanstack/solid-router'
export function Post() {
  const params = useParams({ from: '/posts/$postId' })
  const search = useSearch({ strict: false })
  return <p>{params().postId} {params().postId.length} {search().page}</p>
}
`,
    }),
    `${PARSE}
     const router = tanstackSolidRouter();
     const root = parseFile("src/components/Post.tsx");
     return [
       router.findRouteReads(root).map((r) => [r.hook, r.routeId, r.strict, r.accessorCalls.map((c) => c.text())]),
       router.findParamReads(root).length,
     ];`,
  );
  assert.deepEqual(run.output, [
    [
      ["useParams", "/posts/$postId", true, ["params()", "params()"]],
      ["useSearch", null, false, ["search()"]],
    ],
    1,
  ]);
});

test("a route's components are read as Solid components, by the option that names them", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": `import { createFileRoute } from '@tanstack/solid-router'
import { For } from 'solid-js'
export const Route = createFileRoute('/posts')({
  component: Posts,
  errorComponent: (props) => <p>{props.error.message}</p>,
  loader: () => [],
})
function Posts(props: { title?: string }) {
  return <ul><For each={[1]}>{(n) => <li>{n}</li>}</For></ul>
}
`,
    }),
    `${PARSE}
     const router = tanstackSolidRouter();
     const [definition] = router.findRouteDefinitions(parseFile("src/routes/posts.tsx"));
     return router.routeComponents(definition).map((c) => [c.option, c.component?.nameNode?.text() ?? null, c.component !== null]);`,
  );
  assert.deepEqual(run.output, [
    ["component", "Posts", true],
    ["errorComponent", null, false],
  ]);
});

test("a new layout route imports from @tanstack/solid-router and renders its outlet", async () => {
  const run = await inStep(app({}), `commitChanges(tanstackSolidRouter().addRoute("/posts", { layout: true }));`);
  assert.deepEqual(run.changes, {
    "src/routes/posts/route.tsx": `import { createFileRoute, Outlet } from '@tanstack/solid-router'

export const Route = createFileRoute('/posts')({
  component: RouteComponent,
})

function RouteComponent() {
  return <Outlet />
}
`,
  });
});

test("moving a route renames the links, the read's route and the destructured params that named it", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.$postId.tsx": `import { createFileRoute } from '@tanstack/solid-router'\nexport const Route = createFileRoute('/posts/$postId')({})\n`,
      "src/Nav.tsx": `import { Link, useParams } from '@tanstack/solid-router'
export function Nav() {
  const params = useParams({ from: '/posts/$postId' })
  return <Link to="/posts/$postId" params={{ postId: params().postId }}>Post</Link>
}
`,
    }),
    `commitChanges(tanstackSolidRouter().moveRoute("/posts/$postId", "/blog/$id"));`,
  );
  assert.deepEqual(run.changes, {
    "src/routes/posts.$postId.tsx": null,
    "src/routes/blog/$id.tsx": `import { createFileRoute } from '@tanstack/solid-router'\nexport const Route = createFileRoute('/blog/$id')({})\n`,
    "src/Nav.tsx": `import { Link, useParams } from '@tanstack/solid-router'
export function Nav() {
  const params = useParams({ from: '/blog/$id' })
  return <Link to="/blog/$id" params={{ id: params().postId }}>Post</Link>
}
`,
  });
});
