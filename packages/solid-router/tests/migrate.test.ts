import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { failures, rewrites, ROUTER_1 } from "./harness.ts";

/** Every 1.x → 2.x helper, as a codemod would run them together. */
const all = `const m = solidRouter();
  return { commit: [
    ...m.migrateImports(root),
    ...m.findRouters(root).filter(m.canMigrateRouter).flatMap(m.migrateRouter),
    ...m.findLinks(root).filter(m.canMigrateLink).flatMap(m.migrateLink),
    ...m.findNavigations(root).filter(m.canMigrateNavigate).flatMap(m.migrateNavigate),
    ...m.findApiCalls(root, ["createAsync"]).map((c) => c.node).filter(m.canMigrateCreateAsync).flatMap(m.migrateCreateAsync),
  ] };`;

const migrates = (before: string, after: string) => rewrites(all, { ...ROUTER_1, "a.tsx": before }, { "a.tsx": after });

describe("routers", () => {
  test("a <Router> with <Route>s becomes a module-level createRouter and a render-prop root", async () => {
    await migrates(
      `import { Router, Route } from "@solidjs/router";
import { render } from "solid-js/web";
render(() => (
  <Router root={App}>
    <Route path="/" component={Home} />
    <Route path="/users" component={Users}>
      <Route path="/:id" component={User} preload={preloadUser} />
    </Route>
  </Router>
), document.body);
`,
      `import { createRouter, intentPreload } from "@solidjs/router";
import { render } from "solid-js/web";
const Router = createRouter({
  routes: [
    { path: "/", component: Home },
    { path: "/users", component: Users, children: [{ path: "/:id", component: User, preload: preloadUser }] },
  ],
  preloadLinks: intentPreload(),
});
render(() => (
  <Router>{(props) => <App {...props} />}</Router>
), document.body);
`,
    );
  });

  test("a <HashRouter> passes hashHistory(), and preload={false} drops link preloading", async () => {
    await migrates(
      `import { HashRouter } from "@solidjs/router";
export const app = () => <HashRouter preload={false}>{routes}</HashRouter>;
`,
      `import { createRouter, hashHistory } from "@solidjs/router";
const Router = createRouter({
  routes: routes,
  history: hashHistory(),
});
export const app = () => <Router />;
`,
    );
  });

  test("rootPreload and base become config options", async () => {
    await migrates(
      `import { Router, Route } from "@solidjs/router";
export const app = () => <Router base="/app" rootPreload={preloadAll}><Route path="/" component={Home} /></Router>;
`,
      `import { createRouter, intentPreload } from "@solidjs/router";
const Router = createRouter({
  routes: [
    { path: "/", component: Home },
  ],
  base: "/app",
  preload: preloadAll,
  preloadLinks: intentPreload(),
});
export const app = () => <Router />;
`,
    );
  });

  test("a route that uses a name from inside a function can't move to module scope", async () => {
    const errors = await failures(`const m = solidRouter(); return { commit: m.findRouters(root).flatMap(m.migrateRouter) };`, {
      ...ROUTER_1,
      "a.tsx": `import { Router, Route } from "@solidjs/router";
export function App() {
  const Home = () => <p />;
  return <Router><Route path="/" component={Home} /></Router>;
}
`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:4:45: `Home` is declared inside a function/);
  });

  test("a router that can't migrate keeps its import", async () => {
    await migrates(
      `import { Router } from "@solidjs/router";
export const app = () => <Router {...props} />;
`,
      `import { Router } from "@solidjs/router";
export const app = () => <Router {...props} />;
`,
    );
  });
});

describe("links", () => {
  test("<A> becomes <a>, noScroll noscroll, and object state a JSON string", async () => {
    await migrates(
      `import { A } from "@solidjs/router";
const x = <A href="/a" noScroll state={{ from: "nav" }}>a</A>;
`,
      `const x = <a href="/a" noscroll state={JSON.stringify({ from: "nav" })}>a</a>;
`,
    );
  });

  test("an <A> with activeClass stays an <A>, and so does its import", async () => {
    await migrates(
      `import { A } from "@solidjs/router";
const x = <A href="/a" activeClass="on">a</A>;
`,
      `import { A } from "@solidjs/router";
const x = <A href="/a" activeClass="on">a</A>;
`,
    );
  });
});

describe("navigation and data", () => {
  test("a returned <Navigate> becomes a replacing navigate() during setup", async () => {
    await migrates(
      `import { Navigate } from "@solidjs/router";
const Redirect = () => <Navigate href="/login" />;
`,
      `import { useNavigate } from "@solidjs/router";
const Redirect = () => {
  useNavigate()("/login", { replace: true });
  return null;
};
`,
    );
  });

  test("a <Navigate> inside other JSX fails: it has no setup to run in", async () => {
    const errors = await failures(
      `const m = solidRouter(); return { commit: m.findNavigations(root).flatMap(m.migrateNavigate) };`,
      { ...ROUTER_1, "a.tsx": `import { Navigate } from "@solidjs/router";\nconst x = <Show when={u()} fallback={<Navigate href="/" />}><p /></Show>;\n` },
    );
    assert.match(errors[0] ?? "", /only a <Navigate> that a component returns/);
  });

  test("createAsync becomes createMemo", async () => {
    await migrates(
      `import { createAsync } from "@solidjs/router";
const user = createAsync(() => getUser(id()));
`,
      `import { createMemo } from "solid-js";
const user = createMemo(() => getUser(id()));
`,
    );
  });

  test("renamed exports take their 2.x names, and redirect and json move to @solidjs/web", async () => {
    await migrates(
      `import { cache, action, redirect, json } from "@solidjs/router";
const getUser = cache(fetchUser, "user");
const save = action(async () => { await put(); throw redirect("/"); });
const res = () => json({ ok: true });
`,
      `import { query, formAction } from "@solidjs/router";
import { redirect, respond } from "@solidjs/web";
const getUser = query(fetchUser, "user");
const save = formAction(async () => { await put(); throw redirect("/"); });
const res = () => respond({ ok: true });
`,
    );
  });

  test("a use of useSubmission fails: 2.x has no mechanical replacement", async () => {
    const errors = await failures(`return { commit: solidRouter().migrateImports(root) };`, {
      ...ROUTER_1,
      "a.tsx": `import { useSubmission } from "@solidjs/router";\nconst s = useSubmission(save);\n`,
    });
    assert.match(errors[0] ?? "", /a\.tsx:2:11: `useSubmission` has no 2.x equivalent/);
  });
});
