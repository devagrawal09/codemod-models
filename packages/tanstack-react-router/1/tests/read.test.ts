import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./helpers.ts";

test("[known CLI bug] bare React Router model import loses cross-file Route definitions", async () => {
  const target = app({
    "src/routes/posts.tsx": `import { createFileRoute } from '@tanstack/react-router'; export const Route = createFileRoute('/posts')({});`,
    "src/Post.tsx": `import { Route } from './routes/posts'; export const post = Route.useParams();`,
  });
  const probe = (prime: string) => `
    const path = "src/Post.tsx";
    const use = parse({ path, text: files.read(path) }).root().find("Route.useParams()")!.field("function")!.field("object")!;
    ${prime}
    return tanstackReactRouter().routeOf(use)?.id ?? null;`;
  const expected = "/posts";
  const actual = (await inStep(target, probe(""), true)).output;
  assert.notEqual(actual, expected, "CLI bug fixed: remove the expected failure");
  assert.equal(actual, null);
  assert.equal((await inStep(target, probe('symbols("tsx").definition.get(use);'), true)).output, expected);
});

const route = (id: string, options = "{}") => `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('${id}')(${options})\n`;

/** Parse one target file inside the step. */
const PARSE = `const parseFile = (path: string) => parse({ text: files.read(path), path }).root();`;

const NAVIGATIONS = `import { Link as RouterLink, Navigate, redirect, useNavigate, useRouter, linkOptions, createLink } from '@tanstack/react-router'
import * as TSR from '@tanstack/react-router'
import { Link } from './ui/link'
const ButtonLink = createLink(Button)
export function Nav() {
  const navigate = useNavigate()
  const router = useRouter()
  const go = () => { navigate({ to: '/posts/$postId', params: { postId: '1' } }); router.navigate({ to: '/about' }) }
  if (!user) throw redirect({ to: '/login', search: { next: '/me' } })
  const opts = linkOptions({ to: '/settings' })
  return <>
    <RouterLink to="/posts" search={{ page: 2 }}>Posts</RouterLink>
    <TSR.Link to={'/users'} />
    <ButtonLink to="/billing" />
    <Navigate to="/home" />
    <Link to="/not-the-router">Local</Link>
  </>
}
`;

test("navigations are found through aliases, namespaces and createLink, and not local components", async () => {
  const run = await inStep(
    app({ "src/Nav.tsx": NAVIGATIONS, "src/ui/link.tsx": `export function Link(props: any) { return <a {...props} /> }\n` }),
    `${PARSE}
     return tanstackReactRouter().findNavigations(parseFile("src/Nav.tsx")).map((n) => [n.kind, n.to]);`,
  );
  assert.deepEqual(run.output, [
    ["navigate", "/posts/$postId"],
    ["navigate", "/about"],
    ["redirect", "/login"],
    ["link-options", "/settings"],
    ["link", "/posts"],
    ["link", "/users"],
    ["link", "/billing"],
    ["navigate-component", "/home"],
  ]);
});

test("a Link re-exported through a workspace barrel is the router's", async () => {
  const run = await inStep(
    app({
      "src/router-exports.ts": `export { Link } from '@tanstack/react-router'\n`,
      "src/Nav.tsx": `import { Link } from './router-exports'\nexport const Nav = () => <Link to="/posts" />\n`,
    }),
    `${PARSE}
     return tanstackReactRouter().findNavigations(parseFile("src/Nav.tsx")).map((n) => n.to);`,
  );
  assert.deepEqual(run.output, ["/posts"]);
});

test("a router imported from another module navigates, in a .ts file", async () => {
  const run = await inStep(
    app({
      "src/router.ts": `import { createRouter } from '@tanstack/react-router'\nexport const router = createRouter({})\n`,
      "src/go.ts": `import { router } from './router'\nexport const go = () => router.navigate({ to: '/posts' })\n`,
    }),
    `${PARSE}
     return tanstackReactRouter().findNavigations(parseFile("src/go.ts")).map((n) => n.to);`,
  );
  assert.deepEqual(run.output, ["/posts"]);
});

test("route reads name the route through from, Route and getRouteApi", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": route("/posts", "{ component: Posts }") + `function Posts() { const { page } = Route.useSearch(); return page }\n`,
      "src/components/Pager.tsx": `import { useSearch, getRouteApi, useParams } from '@tanstack/react-router'
const api = getRouteApi('/posts/$postId')
export function Pager() {
  const a = useSearch({ from: '/posts' })
  const b = api.useParams()
  const c = useParams({ strict: false })
  return [a, b, c]
}
`,
    }),
    `${PARSE}
     const r = tanstackReactRouter();
     return ["src/routes/posts.tsx", "src/components/Pager.tsx"].flatMap((f) => r.findRouteReads(parseFile(f)).map((x) => [x.hook, x.routeId, x.strict]));`,
  );
  assert.deepEqual(run.output, [
    ["useSearch", "/posts", true],
    ["useSearch", "/posts", true],
    ["useParams", "/posts/$postId", true],
    ["useParams", null, false],
  ]);
});
