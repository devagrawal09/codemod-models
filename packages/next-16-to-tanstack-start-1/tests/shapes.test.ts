// App shapes real Next.js apps have: where the app is, how its routes nest, its config file. Each
// run must give output that makes sense or flag what it leaves.
import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate } from "./harness.ts";

const page = (name: string) => `export default function ${name}() {\n  return <p>${name}</p>;\n}\n`;

test("a segment's loading, error and not-found apply to the pages below it, as in Next.js", async () => {
  const out = await migrate({
    "app/loading.tsx": `export default function Loading() {\n  return <p>Loading</p>;\n}\n`,
    "app/error.tsx": `"use client";\nexport default function Error({ error }: { error: Error }) {\n  return <p>{error.message}</p>;\n}\n`,
    "app/blog/error.tsx": `"use client";\nexport default function BlogError() {\n  return <p>Blog error</p>;\n}\n`,
    "app/blog/not-found.tsx": `export default function BlogNotFound() {\n  return <p>No post</p>;\n}\n`,
    "app/blog/page.tsx": page("Blog"),
    "app/blog/[slug]/page.tsx": page("Post"),
    "app/blog/[slug]/loading.tsx": `export default function PostLoading() {\n  return <p>Loading post</p>;\n}\n`,
    "app/about/page.tsx": page("About"),
  });
  const post = out["src/routes/blog/$slug/index.tsx"]!;
  assert.match(post, /import Pending from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/\[slug\]\/loading";/);
  assert.match(post, /import RouteError from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/error";/);
  assert.match(post, /import NotFound from "\.\.\/\.\.\/\.\.\/\.\.\/app\/blog\/not-found";/);
  assert.match(post, /notFoundComponent: NotFound,/);
  const blog = out["src/routes/blog/index.tsx"]!;
  assert.match(blog, /import Pending from "\.\.\/\.\.\/\.\.\/app\/loading";/);
  assert.match(blog, /import NotFound from "\.\.\/\.\.\/\.\.\/app\/blog\/not-found";/);
  const about = out["src/routes/about/index.tsx"]!;
  assert.match(about, /import RouteError from "\.\.\/\.\.\/\.\.\/app\/error";/);
  // The root's not-found is the root route's, not each page's.
  assert.doesNotMatch(about, /notFoundComponent/);
});
