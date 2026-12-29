import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

test("typed Route keys include plain rewrite and redirect sources, but never guess a regexp", async () => {
  const read = (source: string) => inStep(() => {
    const n = next();
    const root = n.getAppRouterApp();
    return n.typedRouteKeys(root, n.getAppRouterFiles(root), false);
  }, app({
    "app/page.tsx": "export default function Home() { return null; }",
    "app/posts/[id]/page.tsx": "export default function Post() { return null; }",
    "next.config.ts": `export default { typedRoutes: true,
       async redirects() { return [{ source: '/old', destination: '/', permanent: true }]; },
       async rewrites() { return [{ source: '${source}', destination: '/posts/:id' }]; },
    };`,
  }));
  assert.deepEqual(await read("/shortcut/:id"), { keys: ["/", "/old", "/posts/[id]", "/shortcut/[id]"] });
  assert.match((await read("/shortcut/:id(a|b)") as { reason: string }).reason, /rewrites/);
});

for (const path of ["app/%5fhidden/page.tsx", "app/%5Fhidden/page.tsx", "pages/archive.tsx"]) {
  test(`do not claim a complete typed link set with ${path}`, async () => {
    const result = await inStep(() => {
      const n = next();
      const root = n.getAppRouterApp();
      return n.typedRouteKeys(root, n.getAppRouterFiles(root), false);
    }, app({
      "next.config.ts": "export default { typedRoutes: true };",
      "app/page.tsx": "export default function Home() { return null; }",
      [path]: "export default function Archive() { return null; }",
    }));
    assert.ok(Object.hasOwn(result as object, "reason"));
  });
}

test("an imported config spread can override the visible rewrite method", async () => {
  const facts = await inStep(() => {
    const n = next();
    const root = n.getAppRouterApp();
    return n.typedRouteKeys(root, n.getAppRouterFiles(root), false);
  }, app({
    "app/page.tsx": "export default function Home() { return null; }",
    "overrides.mjs": `export default { async rewrites() { return [{ source: '/new', destination: '/' }]; } };`,
    "next.config.ts": `import overrides from './overrides.mjs';
       export default { typedRoutes: true, async rewrites() { return [{ source: '/old', destination: '/' }]; }, ...overrides };`,
  }));
  assert.ok(Object.hasOwn(facts as object, "reason"), JSON.stringify(facts));
});

test("a fully read local config spread uses the last rewrite", async () => {
  const facts = await inStep(() => {
    const n = next();
    const root = n.getAppRouterApp();
    return n.typedRouteKeys(root, n.getAppRouterFiles(root), false);
  }, app({
    "app/page.tsx": "export default function Home() { return null; }",
    "next.config.ts": `const overrides = { async rewrites() { return [{ source: '/new', destination: '/' }]; } };
       export default { typedRoutes: true, async rewrites() { return [{ source: '/old', destination: '/' }]; }, ...overrides };`,
  }));
  assert.deepEqual(facts, { keys: ["/", "/new"] });
});
