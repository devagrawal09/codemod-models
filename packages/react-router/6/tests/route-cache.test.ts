import assert from "node:assert/strict";
import { test } from "node:test";
import { runWorkflow } from "codemod/testing";
import { RR6, query } from "./helpers.ts";

test("asking every route for its links in an 80-route app stays under a second", async (t) => {
  const count = 80;
  const nav = (i: number) => `import { Link } from "react-router-dom"; export default () => <Link to="/page${i}">Visit</Link>;`;
  const indices = Array.from({ length: count }, (_, i) => i);
  const target = {
    "package.json": RR6,
    "src/main.tsx": `import { createBrowserRouter } from "react-router-dom"; export const router = createBrowserRouter([${indices.map((i) => `{ path: "/page${i}" }`).join(",")}]);`,
    ...Object.fromEntries(indices.map((i) => [`src/page${i}.tsx`, nav(i)])),
  };
  const { linkCounts, ms } = await query(target, "src/main.tsx", `
    const start = Date.now();
    const linkCounts = rr.routes(root).map((route) => rr.linksTo(route).length);
    return { linkCounts, ms: Date.now() - start };
  `);
  t.diagnostic(`route/link pass: ${ms} ms`);
  assert.deepEqual(linkCounts, Array(count).fill(1));
  assert.ok(ms < 1000, `route/link pass took ${ms} ms`);
});

test("different files in one app share its route records", async () => {
  assert.equal(await query({
    "package.json": RR6,
    "src/main.tsx": `import { createBrowserRouter } from "react-router-dom";
      export const router = createBrowserRouter([{ path: "/before" }]);`,
    "src/nav.tsx": "export default () => null;",
  }, "src/main.tsx", `
    return rr.routes(root)[0] === rr.routes("src/nav.tsx")[0];
  `), true);
});

test("a model in the next step sees committed route and link edits", async () => {
  const run = await runWorkflow(new URL("./workflows/cache-after-edit.ts", import.meta.url), {
    host: "quickjs",
    target: {
      "package.json": RR6,
      "src/main.tsx": `import { createBrowserRouter, Link } from "react-router-dom";
        export const router = createBrowserRouter([{ path: "/before" }]);
        export const Nav = () => <Link to="/before">Visit</Link>;`,
    },
  });
  assert.deepEqual(run.ok ? run.output : run.steps.map((s) => s.error), ["/after", "/after"]);
});
