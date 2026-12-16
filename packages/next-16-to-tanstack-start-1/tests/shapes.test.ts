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

test("a layout's URL no page serves is a 404, as in Next.js, through an index route that throws notFound()", async () => {
  const out = await migrate({
    "app/[team]/(dashboard)/layout.tsx": `export default function Dash({ children }: { children: React.ReactNode }) {\n  return <section>{children}</section>;\n}\n`,
    "app/[team]/(dashboard)/settings/page.tsx": page("Settings"),
    "app/admin/layout.tsx": `export default function Admin({ children }: { children: React.ReactNode }) {\n  return <div>{children}</div>;\n}\n`,
    "app/admin/page.tsx": page("Admin"),
  });
  assert.equal(
    out["src/routes/$team/_dashboard/index.tsx"],
    `import { createFileRoute, notFound } from "@tanstack/react-router";\n\nexport const Route = createFileRoute("/$team/_dashboard/")({\n  // Next.js had no page here, only layout.tsx, so the URL was a 404.\n  beforeLoad: () => {\n    throw notFound();\n  },\n});\n`,
  );
  // A layout whose URL has a page gets no such route.
  assert.equal(out["src/routes/admin/index.tsx"]?.includes("throw notFound()"), false);
});

test("a next.config that exports a function of the phase is called with it, its requires as imports", async () => {
  const out = await migrate({
    "next.config.js": `const { PHASE_DEVELOPMENT_SERVER } = require("next/constants");\nconst path = require("node:path");\nmodule.exports = (phase, { defaultConfig }) => {\n  return {\n    reactStrictMode: phase === PHASE_DEVELOPMENT_SERVER,\n    env: { ROOT: path.resolve(".") },\n    async rewrites() {\n      return [{ source: "/a", destination: "/b" }];\n    },\n  };\n};\n`,
  });
  const config = out["app.config.ts"]!;
  assert.match(config, /^import \{ PHASE_DEVELOPMENT_SERVER \} from "\.\/src\/start\/next\/constants";\nimport path from "node:path";\n/);
  assert.match(config, /\nconst nextConfigFunction = \(phase, \{ defaultConfig \}\) => \{\n/);
  assert.match(config, /\nexport default await nextConfigFunction\(process\.env\.NODE_ENV === "production" \? "phase-production-server" : "phase-development-server", \{ defaultConfig: \{\} \}\);\n$/);
  assert.doesNotMatch(config, /require\(/);
  assert.ok(out["src/start/next/constants.ts"]);
});

test("an ES next.config's next/constants import goes to the stand-in, not away", async () => {
  const out = await migrate({
    "next.config.mjs": `import { PHASE_PRODUCTION_BUILD } from "next/constants";\nexport default function config(phase) {\n  return { env: { BUILDING: String(phase === PHASE_PRODUCTION_BUILD) } };\n}\n`,
  });
  assert.match(out["app.config.ts"]!, /^import \{ PHASE_PRODUCTION_BUILD \} from "\.\/src\/start\/next\/constants";/);
  assert.match(out["app.config.ts"]!, /const nextConfigFunction = function config\(phase\) \{/);
});
