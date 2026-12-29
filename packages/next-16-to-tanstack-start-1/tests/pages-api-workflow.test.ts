// The workflow on apps with pages router API routes: which ones become Start server routes and
// where, the files it writes, and what it leaves out or flags.
import { test } from "node:test";
import assert from "node:assert/strict";

import { migrate, outputOf } from "./harness.ts";

const USER = `import type { NextApiRequest, NextApiResponse } from "next";

export default function handler(req: NextApiRequest, res: NextApiResponse) {
  res.json({ id: req.query.id });
}
`;

const HANDLER = `export default function handler(req, res) {\n  res.end();\n}\n`;
const EDGE = `export const config = { runtime: "edge" };\nexport default (req: Request) => new Response("hi");\n`;

/** The flags on pages/ files, as [file, line, why]. */
async function pagesFlags(files: Record<string, string>) {
  const { flagged } = await outputOf(files);
  return flagged.filter((f) => f.file.startsWith("pages/")).map((f) => [f.file, f.line ?? null, f.why] as const);
}

// ------------------------------------------------------------ where each route goes ---

test("each pages API route keeps its URL as a server route file", async () => {
  const files = ["pages/api/index.ts", "pages/api/users/index.ts", "pages/api/users/[id].ts", "pages/api/files/[...path].ts", "pages/api/feed.xml.ts"];
  const out = await migrate(Object.fromEntries(files.map((file) => [file, HANDLER])));
  const routes: [string, string][] = [
    ["src/routes/api/feed[.]xml/route.ts", "/api/feed.xml"],
    ["src/routes/api/files/$/route.ts", "/api/files/$"],
    ["src/routes/api/route.ts", "/api"],
    ["src/routes/api/users/$id/route.ts", "/api/users/$id"],
    ["src/routes/api/users/route.ts", "/api/users"],
  ];
  for (const [file, id] of routes) assert.match(out[file] ?? "", new RegExp(`createFileRoute\\(${JSON.stringify(id).replace(/[$.]/g, "\\$&")}\\)`), file);
  assert.deepEqual(await pagesFlags(Object.fromEntries(files.map((file) => [file, HANDLER]))), []);
});

test("an optional catch-all serves its path with and without the rest, from two route files", async () => {
  const out = await migrate({ "pages/api/docs/[[...slug]].ts": HANDLER });
  assert.match(out["src/routes/api/docs/index.ts"]!, /createFileRoute\("\/api\/docs\/"\)/);
  assert.match(out["src/routes/api/docs/$/route.ts"]!, /createFileRoute\("\/api\/docs\/\$"\)/);
  for (const file of ["src/routes/api/docs/index.ts", "src/routes/api/docs/$/route.ts"]) {
    assert.ok(out[file]!.includes(`segments: ["api","docs",{"param":"slug","kind":"optionalCatchAll"}]`), file);
  }
});

test("the route file imports the handler and its config and answers every method", async () => {
  const out = await migrate({ "pages/api/users/[id].ts": `export const config = { api: { bodyParser: false } };\n${HANDLER}` });
  assert.equal(
    out["src/routes/api/users/$id/route.ts"],
    `// Next.js served pages/api/users/[id].ts at /api/users/[id]. Written by the Next.js to TanStack Start codemod.
import { createFileRoute } from "@tanstack/react-router";
import handler, { config } from "../../../../../pages/api/users/[id]";
import { pagesApiHandler } from "../../../../start/pages-api";

export const Route = createFileRoute("/api/users/$id")({
  // Every method reaches the handler, as in Next.js, which leaves 405s to it.
  server: {
    handlers: {
      ANY: pagesApiHandler(handler, { segments: ["api","users",{"param":"id","kind":"dynamic"}], config }),
    },
  },
});
`,
  );
});

// ---------------------------------------------------------- what it leaves or flags ---

test("routes the app can't have as written are left out with why", async () => {
  const files = {
    "pages/api/edge.ts": EDGE,
    "pages/api/none.ts": `export const value = 1;\n`,
    "pages/api/value.ts": `export default { not: "a function" };\n`,
    "pages/api/_lib/db.ts": HANDLER,
  };
  const out = await migrate(files);
  assert.deepEqual(Object.keys(out).filter((file) => file.startsWith("src/routes/api/")), []);
  const flags = await pagesFlags(files);
  assert.deepEqual(
    flags.map(([file, line]) => [file, line]),
    [
      ["pages/api/_lib/db.ts", null],
      ["pages/api/edge.ts", 1],
      ["pages/api/none.ts", null],
      ["pages/api/value.ts", null],
    ],
  );
  assert.match(flags[0]![2], /the path segment "_lib" means something else to TanStack Router's file routes/);
  assert.match(flags[1]![2], /config\.runtime "edge"/);
  assert.match(flags[2]![2], /without a default export/);
  assert.match(flags[3]![2], /the default export isn't a function/);
});

test("config the route can't honor, and APIs with nothing to run on, are flagged on a route that's still written", async () => {
  const files = {
    "pages/api/a.ts": `export const config = { maxDuration: 30, api: { bodyParser: { sizeLimit: "4mb", strict: true } } };\nexport default async function handler(req, res) {\n  await res.revalidate("/");\n  res.end();\n}\n`,
    "pages/api/b.ts": `export const config = makeConfig();\n${HANDLER}`,
  };
  const out = await migrate(files);
  assert.match(out["src/routes/api/a/route.ts"]!, /segments: \["api","a"\], config \}/);
  assert.match(out["src/routes/api/b/route.ts"]!, /segments: \["api","b"\], config \}/);
  const flags = await pagesFlags(files);
  assert.deepEqual(
    flags.map(([file, line]) => [file, line]),
    [
      ["pages/api/a.ts", 1],
      ["pages/api/a.ts", 1],
      ["pages/api/a.ts", 3],
      ["pages/api/b.ts", 1],
    ],
  );
  assert.match(flags[0]![2], /config\.maxDuration/);
  assert.match(flags[1]![2], /config\.api\.bodyParser\.strict/);
  assert.match(flags[2]![2], /res\.revalidate\(\)/);
  assert.match(flags[3]![2], /config isn't a literal/);
});

test("a route another file already serves isn't written", async () => {
  const cases: [Record<string, string>, string, RegExp][] = [
    [{ "pages/api/users.ts": HANDLER, "pages/api/users/index.ts": HANDLER }, "pages/api/users/index.ts", /pages\/api\/users\.ts already serves \/api\/users \(Next\.js refuses both\)/],
    [{ "pages/api/docs/index.ts": HANDLER, "pages/api/docs/[[...slug]].ts": HANDLER }, "pages/api/docs/index.ts", /already serves \/api\/docs through an optional catch-all/],
    [{ "app/api/users/[slug]/route.ts": `export function GET() { return new Response("app"); }\n`, "pages/api/users/[id].ts": HANDLER }, "pages/api/users/[id].ts", /app\/api\/users\/\[slug\]\/route\.ts serves \/api\/users\/\[slug\] too/],
    [{ "app/api/hello/route.ts": `export function GET() { return new Response("app"); }\n`, "pages/api/hello.ts": HANDLER }, "pages/api/hello.ts", /app\/api\/hello\/route\.ts serves \/api\/hello too/],
  ];
  for (const [files, left, why] of cases) {
    const flags = await pagesFlags(files);
    assert.deepEqual(flags.map(([file]) => file), [left], Object.keys(files).join(", "));
    assert.match(flags[0]![2], why);
  }
});

// ------------------------------------------------------------- what the app gets ---

test("a pages API route becomes a server route that calls it, and the app gets the adapter and srvx", async () => {
  const out = await migrate({ "pages/api/users/[id].ts": USER });
  assert.match(out["src/routes/api/users/$id/route.ts"]!, /createFileRoute\("\/api\/users\/\$id"\)/);
  assert.match(out["src/routes/api/users/$id/route.ts"]!, /import handler from "\.\.\/\.\.\/\.\.\/\.\.\/\.\.\/pages\/api\/users\/\[id\]";/);
  assert.match(out["src/routes/api/users/$id/route.ts"]!, /ANY: pagesApiHandler\(handler, \{ segments: \["api","users",\{"param":"id","kind":"dynamic"\}\] \}\)/);
  assert.ok(out["src/start/pages-api.ts"]);
  assert.match(out["src/start/metadata.ts"]!, /export type \{ NextApiHandler, NextApiRequest, NextApiResponse, PageConfig \} from "\.\/pages-api";/);
  assert.match(out["pages/api/users/[id].ts"]!, /^import type \{ NextApiRequest, NextApiResponse \} from "\.\.\/\.\.\/\.\.\/src\/start\/metadata";/);
  assert.equal(JSON.parse(out["package.json"]!).dependencies.srvx, "1.0.8");
});

test("an app without pages API routes omits the adapter but declares srvx for its dev middleware", async () => {
  const out = await migrate({});
  assert.equal(out["src/start/pages-api.ts"], undefined);
  assert.doesNotMatch(out["src/start/metadata.ts"]!, /pages-api/);
  assert.match(out["src/start/static-headers-dev.ts"] ?? "", /from "srvx\/static"/);
  assert.equal(JSON.parse(out["package.json"]!).dependencies.srvx, "1.0.8");
});

test("a route with config passes it on, and a wrapped or renamed default export is still the handler", async () => {
  const out = await migrate({
    "pages/api/upload.ts": `export const config = { api: { bodyParser: false } };\nexport default withAuth(async (req, res) => res.end());\n`,
    "pages/api/named.js": `function handler(req, res) { res.end(); }\nexport { handler as default };\n`,
  });
  assert.match(out["src/routes/api/upload/route.ts"]!, /import handler, \{ config \} from/);
  assert.match(out["src/routes/api/upload/route.ts"]!, /segments: \["api","upload"\], config \}/);
  assert.ok(out["src/routes/api/named/route.ts"]);
});

test("what the route can't keep is flagged with its file and line", async () => {
  const flags = await pagesFlags({
    "pages/api/edge.ts": EDGE,
    "pages/api/revalidate.ts": `export default async function handler(req, res) {\n  await res.revalidate("/");\n  res.json({ ok: true });\n}\n`,
    "pages/api/io.ts": `export default function handler(req, res) {\n  if (!res.socket.server.io) res.socket.server.io = {};\n  res.end();\n}\n`,
    "pages/api/data.ts": `export default { not: "a function" };\n`,
    "app/api/hello/route.ts": `export function GET() { return new Response("app"); }\n`,
    "pages/api/hello.ts": `export default function handler(req, res) { res.end("pages"); }\n`,
  });
  assert.deepEqual(
    flags.map(([file, line]) => [file, line]),
    [
      ["pages/api/data.ts", null],
      ["pages/api/edge.ts", 1],
      ["pages/api/hello.ts", null],
      ["pages/api/io.ts", 2],
      ["pages/api/io.ts", 2],
      ["pages/api/revalidate.ts", 2],
    ],
  );
  assert.match(flags.find(([file]) => file === "pages/api/hello.ts")![2], /app\/api\/hello\/route\.ts serves \/api\/hello too/);
});

test("a route that's left out gets no route file", async () => {
  const out = await migrate({ "pages/api/edge.ts": EDGE });
  assert.equal(out["src/routes/api/edge/route.ts"], undefined);
  assert.equal(out["src/start/pages-api.ts"], undefined);
});
