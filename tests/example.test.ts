import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, symlinkSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { app } from "./helpers.ts";

const EXAMPLE = fileURLToPath(new URL("../examples/rename-route/", import.meta.url));
const link = `${EXAMPLE}node_modules/@jssg-models/tanstack-router-1`;
if (!existsSync(link)) {
  mkdirSync(`${EXAMPLE}node_modules/@jssg-models`, { recursive: true });
  symlinkSync(fileURLToPath(new URL("..", import.meta.url)), link, "dir");
}
if (!existsSync(`${EXAMPLE}node_modules/codemod`)) symlinkSync(fileURLToPath(new URL("../node_modules/codemod", import.meta.url)), `${EXAMPLE}node_modules/codemod`, "dir");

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
