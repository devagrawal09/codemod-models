import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep, stepError } from "./helpers.ts";

const route = (id: string, options = "{}") => `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('${id}')(${options})\n`;

test("addRoute creates the route file with its id and a placeholder component", async () => {
  const run = await inStep(app({ "src/routes/posts.tsx": route("/posts") }), `commitChanges(tanstackRouter().addRoute("/posts/$postId/comments"));`);
  assert.deepEqual(run.changes, {
    "src/routes/posts/$postId/comments.tsx": `import { createFileRoute } from '@tanstack/react-router'

export const Route = createFileRoute('/posts/$postId/comments')({
  component: RouteComponent,
})

function RouteComponent() {
  return <div>Hello "/posts/$postId/comments"!</div>
}
`,
  });
});

test("addRoute follows the project's quote style and semicolons, and takes options as code", async () => {
  const run = await inStep(
    app({ "tsr.config.json": JSON.stringify({ quoteStyle: "double", semicolons: true }) }, { "@tanstack/solid-router": "^1.120.0" }),
    `commitChanges(tanstackRouter().addRoute("/about", { options: { component: "About", loader: "() => fetchAbout()" } }));`,
  );
  assert.equal(
    run.changes["src/routes/about.tsx"],
    `import { createFileRoute } from "@tanstack/solid-router";

export const Route = createFileRoute("/about")({
  component: About,
  loader: () => fetchAbout(),
});
`,
  );
});

test("addRoute throws when another route already matches the path", async () => {
  const error = await stepError(app({ "src/routes/(app)/posts.tsx": route("/(app)/posts") }), `tanstackRouter().addRoute("/posts");`);
  assert.match(error, /addRoute\('\/posts'\): '\/\(app\)\/posts' \(src\/routes\/\(app\)\/posts\.tsx\) already matches \/posts/);
});

test("moveRoute moves the file, its id and every literal link to it", async () => {
  const run = await inStep(
    app({
      "src/routes/about.tsx": route("/about"),
      "src/components/Footer.tsx": `import { Link, useNavigate } from '@tanstack/react-router'
export function Footer() {
  const navigate = useNavigate()
  return <Link to="/about" onClick={() => navigate({ to: '/about' })}>About</Link>
}
`,
    }),
    `commitChanges(tanstackRouter().moveRoute("/about", "/company/about"));`,
  );
  assert.deepEqual(run.changes, {
    "src/routes/about.tsx": null,
    "src/routes/company/about.tsx": route("/company/about"),
    "src/components/Footer.tsx": `import { Link, useNavigate } from '@tanstack/react-router'
export function Footer() {
  const navigate = useNavigate()
  return <Link to="/company/about" onClick={() => navigate({ to: '/company/about' })}>About</Link>
}
`,
  });
});

test("moveRoute moves a layout with the routes under it, keeping flat file names flat", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.tsx": route("/posts"),
      "src/routes/posts.index.tsx": route("/posts/"),
      "src/routes/posts.$postId.tsx": route("/posts/$postId"),
      "src/routes/index.tsx": `import { createFileRoute, Link } from '@tanstack/react-router'
export const Route = createFileRoute('/')({ component: () => <Link to="/posts/$postId" params={{ postId: '1' }} /> })
`,
    }),
    `commitChanges(tanstackRouter().moveRoute("/posts", "/blog"));`,
  );
  assert.deepEqual(Object.keys(run.changes).sort(), [
    "src/routes/blog.$postId.tsx",
    "src/routes/blog.index.tsx",
    "src/routes/blog.tsx",
    "src/routes/index.tsx",
    "src/routes/posts.$postId.tsx",
    "src/routes/posts.index.tsx",
    "src/routes/posts.tsx",
  ]);
});

test("moveRoute renames a path param in links to the route and in destructured useParams", async () => {
  const run = await inStep(
    app({
      "src/routes/posts.$postId.tsx": `import { createFileRoute } from '@tanstack/react-router'
export const Route = createFileRoute('/posts/$postId')({ component: Post })
function Post() { const { postId } = Route.useParams(); return postId }
`,
      "src/Nav.tsx": `import { Link } from '@tanstack/react-router'
export const Nav = ({ postId }) => <Link to="/posts/$postId" params={{ postId }} />
`,
    }),
    `commitChanges(tanstackRouter().moveRoute("/posts/$postId", "/posts/$id"));`,
  );
  assert.deepEqual([run.changes["src/routes/posts.$postId.tsx"], run.changes["src/routes/posts/$id.tsx"], run.changes["src/Nav.tsx"]], [
    null,
    `import { createFileRoute } from '@tanstack/react-router'
export const Route = createFileRoute('/posts/$id')({ component: Post })
function Post() { const { id: postId } = Route.useParams(); return postId }
`,
    `import { Link } from '@tanstack/react-router'
export const Nav = ({ postId }) => <Link to="/posts/$id" params={{ id: postId }} />
`,
  ]);
});

test("removeRoute throws while something links to the route", async () => {
  const error = await stepError(
    app({ "src/routes/about.tsx": route("/about"), "src/Nav.tsx": `import { Link } from '@tanstack/react-router'\nexport const Nav = () => <Link to="/about" />\n` }),
    `tanstackRouter().removeRoute("/about");`,
  );
  assert.match(error, /removeRoute\('\/about'\): src\/Nav\.tsx:2 links to it/);
});

test("setRouteOption adds an option on its own line in a multiline object", async () => {
  const run = await inStep(
    app({ "src/routes/posts.tsx": route("/posts", "{\n  component: Posts,\n}") }),
    `const r = tanstackRouter();
     const root = parse({ text: files.read("src/routes/posts.tsx"), path: "src/routes/posts.tsx" }).root();
     const [def] = r.findRouteDefinitions(root);
     commitChanges(r.setRouteOption(def, "loader", "async () => {\\n  return fetchPosts()\\n}"));`,
  );
  assert.equal(run.changes["src/routes/posts.tsx"], route("/posts", "{\n  component: Posts,\n  loader: async () => {\n    return fetchPosts()\n  },\n}"));
});

test("setRouteOption replaces an option or adds it", async () => {
  const run = await inStep(
    app({ "src/routes/posts.tsx": route("/posts", "{ component: Posts }") }),
    `const r = tanstackRouter();
     const root = parse({ text: files.read("src/routes/posts.tsx"), path: "src/routes/posts.tsx" }).root();
     const [def] = r.findRouteDefinitions(root);
     commitChanges([...r.setRouteOption(def, "component", "PostsPage"), ...r.setRouteOption(def, "loader", "() => fetchPosts()")]);`,
  );
  assert.equal(run.changes["src/routes/posts.tsx"], route("/posts", "{ component: PostsPage, loader: () => fetchPosts() }"));
});
