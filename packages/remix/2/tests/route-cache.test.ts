import assert from "node:assert/strict";
import { test } from "node:test";
import { REMIX2, query } from "./helpers.ts";

test("asking every route for its links in an 80-route app stays under a second", async (t) => {
  const count = 80;
  const nav = (i: number) => `import { Link } from "@remix-run/react"; export default () => <Link to="/page${i}">Visit</Link>;`;
  const indices = Array.from({ length: count }, (_, i) => i);
  const target = {
    "package.json": REMIX2,
    "app/root.tsx": "export default function Root() { return null; }",
    ...Object.fromEntries(indices.map((i) => [`app/routes/page${i}.tsx`, nav(i)])),
  };
  const { linkCounts, ms } = await query(target, "app/root.tsx", `
    const start = Date.now();
    const linkCounts = rr.routes(root).filter((route) => route.id !== "root").map((route) => rr.linksTo(route).length);
    return { linkCounts, ms: Date.now() - start };
  `);
  t.diagnostic(`route/link pass: ${ms} ms`);
  assert.deepEqual(linkCounts, Array(count).fill(1));
  assert.ok(ms < 1000, `route/link pass took ${ms} ms`);
});
