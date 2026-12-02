import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative, fileRoutes, framework } from "./fixtures.ts";
import { query, RR7 } from "./helpers.ts";

const links = `return rr.findLinks(root).map((l) => [l.via, l.to, l.routeId]);`;

test("<Link>, redirect() and href() each reach the route their URL or pattern matches", async () => {
  assert.deepEqual(await query(framework, "app/routes/home.tsx", links), [
    ["Link", "/users", "routes/users"],
    ["Link", "/users/${id}?tab=posts", "routes/user"],
    ["redirect", "/login", "routes/login"],
    ["href", "/users/:id", "routes/user"],
  ]);
});

test("a link's params are what its URL puts in each param's place, as source text", async () => {
  assert.deepEqual(await query(framework, "app/routes/home.tsx", `return rr.findLinks(root)[1].params;`), { id: "${id}" });
});

test("a relative link resolves against the route it is rendered in", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `const l = rr.findLinks(root)[0]; return [l.to, l.relative, rr.routeById(root, l.routeId).fullPath];`), ["teams/7", true, "/teams/:teamId"]);
});

test("links are recognized through aliases and namespace imports, and a local Link is not React Router's", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `return rr.findLinks(root).map((l) => l.to);`), ["teams/7", "/about"]);
});

test("navigate() from useNavigate() is a link", async () => {
  assert.deepEqual(await query(dataRouter, "src/main.tsx", `return rr.findLinks(root).filter((l) => l.via === "navigate").map((l) => l.routeId);`), ["src/main.tsx:0-0"]);
});

test("a <Form> without an action posts to the route it is in", async () => {
  const app = { ...framework, "app/routes/login.tsx": `import { Form } from "react-router";\nexport default function Login() {\n  return <Form method="post" />;\n}\n` };
  assert.equal(await query(app, "app/routes/login.tsx", `return rr.findLinks(root)[0].routeId;`), "routes/login");
});

test("fetcher.Form, fetcher.load and useSubmit's action are links", async () => {
  const app = {
    ...framework,
    "app/routes/stats.tsx": `import { useFetcher, useSubmit } from "react-router";
export default function Stats() {
  const fetcher = useFetcher();
  const submit = useSubmit();
  fetcher.load("/users");
  submit(null, { action: "/login", method: "post" });
  return <fetcher.Form action="/users/1" />;
}
`,
  };
  assert.deepEqual(await query(app, "app/routes/stats.tsx", links), [
    ["fetcher.Form", "/users/1", "routes/user"],
    ["fetcher.load", "/users", "routes/users"],
    ["submit", "/login", "routes/login"],
  ]);
});

test("the links lookup goes from a route's declaration to every link that reaches it, across files", async () => {
  const body = `const users = rr.routeById(root, "routes/users");
    return rr.links(root).get(users.node).map((e) => e.via + " " + e.node.getRoot().relativeFilename());`;
  assert.deepEqual(await query(framework, "app/routes.ts", body), ["Link app/routes/home.tsx"]);
});

test("linksTo lists the links that reach a file route", async () => {
  assert.deepEqual(await query(fileRoutes, "app/root.tsx", `return rr.linksTo(rr.routeById(root, "routes/users.$id.edit")).map((l) => l.to);`), ["/users/3/edit"]);
});

test("a URL on another origin reaches no route", async () => {
  const app = { "package.json": RR7, "src/a.tsx": `import { Link } from "react-router";\nexport const a = <Link to="https://example.com/users" />;\n` };
  assert.equal(await query(app, "src/a.tsx", `return rr.findLinks(root)[0].routeId;`), null);
});
