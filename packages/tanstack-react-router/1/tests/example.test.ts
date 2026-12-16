import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, lstatSync, mkdirSync, symlinkSync } from "node:fs";

const lstatOrNull = (path: string) => lstatSync(path, { throwIfNoEntry: false }) ?? null;
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/rename-route/", import.meta.url));
mkdirSync(`${EXAMPLE}node_modules/@codemod-models`, { recursive: true });
// The example's dependencies, as an install would link them: this model and the models it builds on.
for (const [name, dir] of [["tanstack-react-router-1", ".."], ["tanstack-router-1", "../../../tanstack-router/1"], ["react-19", "../../../react/19"]] as const) {
  const link = `${EXAMPLE}node_modules/@codemod-models/${name}`;
  if (!lstatOrNull(link)) symlinkSync(fileURLToPath(new URL(dir, import.meta.url)), link, "dir");
}
// The nearest node_modules/codemod above the package: its own, or the workspace root's.
let codemod = new URL("../node_modules/codemod", import.meta.url);
while (!existsSync(codemod) && new URL("../../node_modules/codemod", codemod).pathname !== codemod.pathname) codemod = new URL("../../node_modules/codemod", codemod);
if (!lstatOrNull(`${EXAMPLE}node_modules/codemod`)) symlinkSync(fileURLToPath(codemod), `${EXAMPLE}node_modules/codemod`, "dir");

test("the rename-route example moves /posts to /blog with its links", async () => {
  const run = await runWorkflow(`${EXAMPLE}workflow.ts`, {
    host: "quickjs",
    params: { from: "/posts", to: "/blog" },
    until: "Move the route",
    target: app({
      "src/routes/posts.tsx": `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('/posts')({})\n`,
      "src/Nav.tsx": `import { Link } from '@tanstack/react-router'\nexport const Nav = () => <Link to="/posts">Blog</Link>\n`,
    }),
  });
  assert.deepEqual(run.changes, {
    "src/routes/posts.tsx": null,
    "src/routes/blog.tsx": `import { createFileRoute } from '@tanstack/react-router'\nexport const Route = createFileRoute('/blog')({})\n`,
    "src/Nav.tsx": `import { Link } from '@tanstack/react-router'\nexport const Nav = () => <Link to="/blog">Blog</Link>\n`,
  });
});
