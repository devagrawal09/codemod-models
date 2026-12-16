// Serves tests/fixtures/pages-api with Next.js 16 and, as the codemod writes it, with TanStack Start
// on Nitro's Node server, sends both the same requests and compares what comes back: status,
// headers the app or the pipeline sets, cookies, bodies, and when a streamed body's first chunk arrives.
// Also answers one request through srvx's native Node path (writing to the server's own response)
// and the same handler through the support module's capture path, outside proxy.ts, to show which
// headers each keeps.
//
// usage: NEXT_MODULES=<dir with node_modules for next@16>
//        START_MODULES=<dir with node_modules for Start, Vite, Nitro, srvx 1.0.8, TypeScript and the types>
//        node tests/tools/pages-api-parity.mjs [--json <file>]
// The Start app's pages API routes, stand-ins, server.ts and rewritten imports are what workflow.ts
// writes for the fixture (run as the tests run it, with codemod/testing); the root route, router,
// vite.config and tsconfig are minimal ones written here, since the fixture has no app router pages.
// Each app is written into its directory (next to its package.json and lockfile, which it keeps), so
// it builds against those packages and nothing is installed. Exits 1 on a difference.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";

const here = dirname(fileURLToPath(import.meta.url));
const pkg = join(here, "../..");
const fixture = join(pkg, "tests/fixtures/pages-api");
const { NEXT_MODULES, START_MODULES } = process.env;
if (!NEXT_MODULES || !START_MODULES) throw new Error("set NEXT_MODULES and START_MODULES");
const jsonAt = process.argv.indexOf("--json");
const NEXT_PORT = Number(process.env.NEXT_PORT ?? 3301);
const START_PORT = Number(process.env.START_PORT ?? 3302);
const env = { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NODE_ENV: "production" };

function walk(dir, base = dir) {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path, base) : [relative(base, path)];
  });
}

function write(root, path, text) {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

function run(cwd, command, args) {
  const result = spawnSync(command, args, { cwd, env, stdio: "inherit" });
  if (result.status !== 0) throw new Error(`${command} ${args.join(" ")} failed in ${cwd}`);
}

const nextDir = NEXT_MODULES;
const startDir = START_MODULES;
const written = ["pages", "src", "proxy.ts", "next.config.ts", "app.config.ts", "vite.config.ts", "tsconfig.json", "next-env.d.ts", ".next", ".output", ".tanstack"];
for (const dir of [nextDir, startDir]) for (const path of written) rmSync(join(dir, path), { recursive: true, force: true });
cpSync(fixture, nextDir, { recursive: true });

// The Start app, as the workflow leaves it: the pages stay put (their next imports pointed at
// src/start), src/routes/api/** call them through src/start/pages-api.ts, src/server.ts runs
// next.config's headers and proxy.ts in front of Start. A root layout and page give the workflow
// the app router app it looks for; what it writes for them is replaced below.
const target = Object.fromEntries(walk(fixture).map((file) => [file, readFileSync(join(fixture, file), "utf8")]));
const migration = await runWorkflow(join(pkg, "workflow.ts"), {
  host: "quickjs",
  params: { install: false, finalize: false },
  target: {
    ...target,
    "package.json": JSON.stringify({ name: "pages-api", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" } }),
    "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return (\n    <html lang="en">\n      <body>{children}</body>\n    </html>\n  );\n}\n`,
    "app/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
  },
});
if (migration.status !== "succeeded") throw new Error(migration.steps.find((s) => s.error)?.error ?? migration.error ?? migration.status);
// echo.ts reads req.preview on purpose (flagged, and always undefined here, as in Next.js without a preview cookie).
for (const flag of migration.output.flagged.filter((f) => f.file.startsWith("pages/"))) console.log(`flagged: ${flag.file}${flag.line ? `:${flag.line}` : ""} ${flag.why}`);
const routeFiles = Object.keys(migration.changes).filter((file) => file.startsWith("src/routes/api/"));
// One route file per fixture route, and two for the optional catch-all.
const fixtureRoutes = Object.keys(target).filter((file) => file.startsWith("pages/api/")).length;
if (routeFiles.length !== fixtureRoutes + 1) throw new Error(`the workflow wrote ${routeFiles.length} route files for ${fixtureRoutes} routes: ${routeFiles.join(", ")}`);
const taken = (file) => /^(pages\/|proxy\.ts$|src\/server\.ts$|src\/start\/|src\/routes\/api\/)/.test(file);
for (const [file, text] of Object.entries({ ...target, ...migration.changes })) if (taken(file) && text !== null) write(startDir, file, text);
write(
  startDir,
  "app.config.ts",
  `import type { NextConfig } from "./src/start/next/request";

export default {
  async headers() {
    return [
      { source: "/api/:path*", headers: [{ key: "x-config", value: "yes" }] },
      { source: "/:probe(native-probe|capture-probe)", headers: [{ key: "x-config", value: "yes" }] },
    ];
  },
} satisfies NextConfig;
`,
);
write(
  startDir,
  "src/router.tsx",
  `import { createRouter } from "@tanstack/react-router";
import { routeTree } from "./routeTree.gen";

export function getRouter() {
  return createRouter({ routeTree });
}
`,
);
write(
  startDir,
  "src/routes/__root.tsx",
  `import type { ReactNode } from "react";
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";

export const Route = createRootRoute({ component: () => <Document><Outlet /></Document> });

function Document({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head><HeadContent /></head>
      <body>{children}<Scripts /></body>
    </html>
  );
}
`,
);
// One handler, answered through srvx's native path (on the server's own Node response) and through
// the support module. proxy.ts doesn't match these paths, so the request still carries srvx's
// runtime.node; next.config's x-config header and the handler's cookie should reach the client.
write(
  startDir,
  "src/probe.ts",
  `import type { IncomingMessage, ServerResponse } from "node:http";

export function probe(_req: IncomingMessage, res: ServerResponse) {
  res.setHeader("Set-Cookie", "a=1; Path=/");
  res.statusCode = 201;
  res.end("probe");
}
`,
);
write(
  startDir,
  "src/routes/native-probe/route.ts",
  `import { createFileRoute } from "@tanstack/react-router";
import { toFetchHandler } from "srvx/node";
import { probe } from "../../probe";

const native = toFetchHandler(probe);

export const Route = createFileRoute("/native-probe")({
  server: { handlers: { ANY: ({ request }) => native(request as never) } },
});
`,
);
write(
  startDir,
  "src/routes/capture-probe/route.ts",
  `import { createFileRoute } from "@tanstack/react-router";
import { pagesApiHandler } from "../../start/pages-api";
import { probe } from "../../probe";

export const Route = createFileRoute("/capture-probe")({
  server: { handlers: { ANY: pagesApiHandler(probe as never, { segments: ["capture-probe"] }) } },
});
`,
);
// A plain server route's HEAD answer: what Start itself does with a HEAD request's status.
write(
  startDir,
  "src/routes/head-probe/route.ts",
  `import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/head-probe")({
  server: { handlers: { ANY: () => new Response("body", { status: 201 }) } },
});
`,
);
// A plain server route that answers 413 without reading the upload: what Start does with the connection after it.
write(
  startDir,
  "src/routes/early-413/route.ts",
  `import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/early-413")({
  server: { handlers: { POST: () => new Response("too large", { status: 413 }) } },
});
`,
);
write(
  startDir,
  "vite.config.ts",
  `import { defineConfig } from "vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import viteReact from "@vitejs/plugin-react";
import { nitro } from "nitro/vite";

export default defineConfig({ plugins: [tanstackStart(), nitro(), viteReact()] });
`,
);
write(
  startDir,
  "tsconfig.json",
  JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "Bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, types: ["node"], lib: ["ES2023", "DOM", "DOM.Iterable"] }, include: ["src", "pages", "proxy.ts", "app.config.ts"] }),
);

run(nextDir, process.execPath, [join(NEXT_MODULES, "node_modules/next/dist/bin/next"), "build"]);
run(startDir, process.execPath, [join(START_MODULES, "node_modules/vite/bin/vite.js"), "build"]);
// The written app typechecks with what it installs: the pages' types come from src/start, not Next.js.
run(startDir, process.execPath, [join(START_MODULES, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"]);

const servers = [
  spawn(process.execPath, [join(NEXT_MODULES, "node_modules/next/dist/bin/next"), "start", "-p", String(NEXT_PORT)], { cwd: nextDir, env, stdio: "inherit" }),
  spawn(process.execPath, [".output/server/index.mjs"], { cwd: startDir, env: { ...env, PORT: String(START_PORT) }, stdio: "inherit" }),
];
const stop = () => servers.forEach((s) => s.kill());
process.on("exit", stop);

async function ready(port) {
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`http://127.0.0.1:${port}/api`);
      return;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  throw new Error(`nothing listening on ${port}`);
}
await Promise.all([ready(NEXT_PORT), ready(START_PORT)]);

const HEADERS = ["content-type", "content-length", "content-encoding", "location", "etag", "allow", "x-config", "x-proxy", "x-handler"];
const big = "x".repeat(2 * 1024 * 1024);
const cases = [
  { name: "api root", path: "/api" },
  { name: "GET echo with query and cookies", path: "/api/echo?a=1&a=2&b=x%20y", headers: { cookie: "c=1; c=2; d=%7B%7D; e=\"q\"" } },
  { name: "POST JSON", method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: JSON.stringify({ n: 1 }) },
  { name: "POST empty JSON", method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: "" },
  { name: "POST invalid JSON", method: "POST", path: "/api/echo", headers: { "content-type": "application/json" }, body: "{" },
  { name: "POST form", method: "POST", path: "/api/echo", headers: { "content-type": "application/x-www-form-urlencoded" }, body: "a=1&a=2&b=%20" },
  { name: "POST text", method: "POST", path: "/api/echo", headers: { "content-type": "text/plain" }, body: "hello" },
  { name: "POST malformed content-type", method: "POST", path: "/api/echo", headers: { "content-type": "application/json; charset" }, body: "{\"n\":1}" },
  { name: "PUT JSON", method: "PUT", path: "/api/echo", headers: { "content-type": "application/json" }, body: "[1]" },
  { name: "DELETE", method: "DELETE", path: "/api/echo" },
  { name: "POST over 1mb", method: "POST", path: "/api/echo", headers: { "content-type": "text/plain" }, body: big },
  { name: "dynamic param", path: "/api/users/42?id=search&x=1" },
  { name: "dynamic param, encoded", path: "/api/users/a%20b?q=x%20y&flag" },
  // Known differences: the same status, or a gap outside the API route itself. Each says why.
  { name: "dynamic param, bad encoding", path: "/api/users/%E0%A4%A", known: "status only: both servers refuse the path before the route runs, each with its own error page" },
  { name: "trailing slash", path: "/api/users/1/", known: "not compared: Next.js redirects /x/ to /x (trailingSlash: false) for every route, which src/start/next/request.ts doesn't do yet" },
  { name: "catch-all", path: "/api/files/a/b%2Fc/d" },
  { name: "catch-all, none", path: "/api/files", known: "status only: Next.js renders its 404 page, the route answers a plain 404" },
  { name: "optional catch-all, none", path: "/api/opt" },
  { name: "optional catch-all, some", path: "/api/opt/x/y" },
  { name: "bodyParser false", method: "POST", path: "/api/raw", headers: { "content-type": "application/json" }, body: "{\"n\":1}" },
  { name: "sizeLimit 10b, under", method: "POST", path: "/api/small", headers: { "content-type": "text/plain" }, body: "0123456789" },
  { name: "sizeLimit 10b, over", method: "POST", path: "/api/small", headers: { "content-type": "text/plain" }, body: "0123456789a" },
  { name: "redirect 308", path: "/api/redirect" },
  { name: "redirect default", path: "/api/redirect?to=default" },
  { name: "405 from the handler", path: "/api/methods" },
  { name: "POST methods", method: "POST", path: "/api/methods" },
  { name: "OPTIONS methods", method: "OPTIONS", path: "/api/methods" },
  { name: "HEAD echo", method: "HEAD", path: "/api/echo" },
  { name: "throws", path: "/api/throws" },
  { name: "send object", path: "/api/send" },
  { name: "send object, If-None-Match", path: "/api/send", etagFrom: "send object" },
  { name: "send buffer", path: "/api/send?kind=buffer" },
  { name: "send number", path: "/api/send?kind=number" },
  { name: "send stream", path: "/api/send?kind=stream" },
  { name: "send 204", path: "/api/send?kind=empty" },
  // Next.js gzips what it can, which buffers a streamed body; identity shows the stream itself.
  { name: "streamed body", path: "/api/stream", headers: { "accept-encoding": "identity" }, timing: true },
  { name: "streamed body, gzip accepted", path: "/api/stream", headers: { "accept-encoding": "gzip" }, timing: true, known: "status and body: Next.js gzips (and so buffers) responses, Nitro's Node server doesn't compress any" },
];

async function call(port, test, etags) {
  const headers = { ...test.headers };
  if (test.etagFrom) headers["if-none-match"] = etags.get(test.etagFrom) ?? "";
  const started = Date.now();
  const response = await fetch(`http://127.0.0.1:${port}${test.path}`, { method: test.method ?? "GET", headers, body: test.body, redirect: "manual" });
  let firstChunk = null;
  let body = "";
  if (response.body) {
    const decoder = new TextDecoder();
    for await (const chunk of response.body) {
      firstChunk ??= Date.now() - started;
      body += decoder.decode(chunk, { stream: true });
    }
  }
  const total = Date.now() - started;
  if (response.headers.get("etag")) etags.set(test.name, response.headers.get("etag"));
  return {
    status: response.status,
    headers: Object.fromEntries(HEADERS.map((h) => [h, response.headers.get(h)]).filter(([, v]) => v !== null)),
    cookies: response.headers.getSetCookie().sort(),
    body: body.length > 300 ? `${body.slice(0, 300)}... (${body.length} chars)` : body,
    ...(test.timing ? { streams: firstChunk !== null && total - firstChunk > 600 } : {}),
  };
}

const results = [];
const etags = { next: new Map(), start: new Map() };
for (const test of cases) {
  // A server may answer and close before a large upload ends: the client sees a reset either way.
  const safely = (port, map) => call(port, test, map).catch((error) => ({ error: error.cause?.code ?? String(error) }));
  const next = await safely(NEXT_PORT, etags.next);
  const start = await safely(START_PORT, etags.start);
  const same = JSON.stringify(next) === JSON.stringify(start);
  const known = test.known && !same ? (test.known.startsWith("not compared") || (next.status === start.status && (!test.known.includes("body") || next.body === start.body))) : false;
  results.push({ name: test.name, same, ...(test.known && !same ? { known: test.known, expected: known } : {}), next, start });
}
// Start only: the two paths for one handler, and a keep-alive connection after an early 413.
const probes = {
  native: await call(START_PORT, { name: "native", path: "/native-probe" }, new Map()),
  capture: await call(START_PORT, { name: "capture", path: "/capture-probe" }, new Map()),
  plainHead: await call(START_PORT, { name: "plain HEAD", method: "HEAD", path: "/head-probe" }, new Map()),
};
const upload = { method: "POST", headers: { "content-type": "text/plain" }, body: big };
const afterEarly413 = [];
for (const path of ["/early-413", "/api/echo"]) {
  const first = await call(START_PORT, { name: path, path, ...upload }, new Map()).catch((e) => ({ error: e.cause?.code ?? String(e) }));
  const next = [];
  for (let i = 0; i < 3; i++) next.push(await call(START_PORT, { name: "after", path: "/api" }, new Map()).then((r) => r.status).catch((e) => e.cause?.code ?? String(e)));
  afterEarly413.push({ path, first: first.status ?? first.error, next });
}
stop();
console.log(`native srvx path: ${JSON.stringify(probes.native)}`);
console.log(`capture path:     ${JSON.stringify(probes.capture)}`);
console.log(`plain Start route, HEAD: ${JSON.stringify(probes.plainHead)}`);
console.log(`requests after a 2mb upload answered 413: ${JSON.stringify(afterEarly413)}`);
for (const r of results) {
  console.log(`${r.same ? "same " : r.expected ? "known" : "DIFF "}  ${r.name}${r.expected ? ` (${r.known})` : ""}`);
  if (!r.same && !r.expected) console.log(`  next:  ${JSON.stringify(r.next)}\n  start: ${JSON.stringify(r.start)}`);
}
if (jsonAt > 0) writeFileSync(process.argv[jsonAt + 1], JSON.stringify({ results, probes, afterEarly413 }, null, 2));
const probesHold = probes.capture.headers["x-config"] === "yes" && probes.capture.status === 201 && afterEarly413.every((a) => a.next.every((s) => s === 200));
if (!probesHold) console.log("the capture path lost a header, or a connection broke after a 413");
process.exitCode = results.every((r) => r.same || r.expected) && probesHold ? 0 : 1;
