// node tests/tools/plugin-route-headers.mjs [--dev]
// next.config headers() on every response the migrated built server sends, whoever produced it, beside Next.js on
// the same fixture: a page, a route.ts handler, a public file, an unmatched URL, and a route a Vite plugin registers
// with Nitro (a `nitro.setup` module pushing method-less handlers, the way a library's plugin serves its endpoints).
// On Next.js that endpoint is a route handler (what such a library's Next.js wrapper generates), so Next.js answers
// for it too. The plugin's own answers are compared: a 200, a 400, a 404, a thrown 500 and a streamed body. Run for an
// app without and with proxy.ts (the two static entries); --dev also asks `vite dev`.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { buildNext, migrateFixture, request, run, withBuiltServer } from "./built-fixture.mjs";

const dev = process.argv.includes("--dev");
const root = mkdtempSync(join(tmpdir(), "next-start-plugin-route-headers-"));
const endpoint = "/.well-known/plugin/v1";

const files = {
  "package.json": JSON.stringify({
    name: "plugin-route-headers", private: true, type: "module",
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" },
  }),
  ".gitignore": "node_modules/\n.next/\n.output/\n",
  "next.config.mjs": `export default {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
          { key: "Content-Security-Policy", value: "default-src 'self'" },
          { key: "Set-Cookie", value: "seen=1" },
          { key: "x-own", value: "rule" },
        ],
      },
      { source: "/:path*", has: [{ type: "header", key: "x-tenant", value: "(?<tenant>[a-z]+)" }], headers: [{ key: "x-tenant-seen", value: ":tenant" }] },
      { source: "/:path*", missing: [{ type: "cookie", key: "session" }], headers: [{ key: "x-anonymous", value: "yes" }] },
      { source: "/.well-known/:path*", headers: [{ key: "x-well-known", value: "yes" }] },
      // A value a cookie fills: bytes no response can carry fail the request, as Next.js does.
      { source: "/.well-known/:path*", has: [{ type: "cookie", key: "who" }], headers: [{ key: "x-who", value: ":who" }] },
    ];
  },
};
`,
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
  "app/page.tsx": `export default function Page() { return <p>home</p>; }\n`,
  "app/api/ping/route.ts": `export function GET() { return Response.json({ pong: true }, { headers: { "x-own": "handler" } }); }\n`,
  "public/logo.svg": `<svg xmlns="http://www.w3.org/2000/svg"/>\n`,
  // The endpoint's own code, shared by both sides: only POST is the library's.
  "plugin-routes/flow.mjs": `export async function POST(request) {
  const url = new URL(request.url);
  if (url.searchParams.has("missing")) return Response.json({ error: "not found" }, { status: 404 });
  if (!request.headers.get("x-plugin-run")) return Response.json({ error: "Missing required headers" }, { status: 400 });
  return Response.json({ ok: true }, { headers: { "x-own": "handler", "set-cookie": "own=1" } });
}
`,
  // The Vite plugin a library ships: a Nitro module that registers its routes for any method.
  "plugin-routes/vite.mjs": `import { fileURLToPath } from "node:url";
const flow = JSON.stringify(fileURLToPath(new URL("./flow.mjs", import.meta.url)));
export function pluginRoutes() {
  return [{
    name: "fixture:plugin-routes",
    nitro: {
      setup(nitro) {
        const add = (route, id, source) => {
          nitro.options.handlers.push({ route, handler: id });
          nitro.options.virtual[id] = source;
        };
        add("${endpoint}/flow", "#plugin-routes/flow", \`import { POST } from \${flow};\\nexport default async ({ req }) => POST(req);\\n\`);
        add("${endpoint}/boom", "#plugin-routes/boom", \`export default () => { throw new Error("PLUGIN_ROUTE_FAILURE"); };\\n\`);
        add("${endpoint}/stream", "#plugin-routes/stream", \`export default () => new Response(new ReadableStream({
  async start(controller) {
    controller.enqueue(new TextEncoder().encode("first;"));
    await new Promise((resolve) => setTimeout(resolve, 600));
    controller.enqueue(new TextEncoder().encode("last"));
    controller.close();
  },
}), { headers: { "content-type": "text/plain" } });\\n\`);
      },
    },
  }];
}
`,
};
// What the library's Next.js wrapper generates into app/: a route handler exporting POST only.
const nextOnly = {
  "app/.well-known/plugin/v1/flow/route.js": `export { POST } from "../../../../../plugin-routes/flow.mjs";\n`,
};
const proxy = `import { NextResponse } from "next/server";
export function proxy() {
  const response = NextResponse.next();
  response.headers.set("x-proxy", "ran");
  return response;
}
export const config = { matcher: ["/((?!_next/static|_next/image).*)"] };
`;

function fixture(name, extra) {
  const dir = join(root, name);
  for (const [path, text] of Object.entries({ ...files, ...extra })) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return dir;
}

/** The plugin, registered in the generated vite.config the way an app adds a library's plugin. */
function registerPlugin(dir) {
  const config = join(dir, "vite.config.ts");
  const text = readFileSync(config, "utf8");
  // The formatter may have respaced the call: matched loosely.
  assert.match(text, /\bnitro\(\{/);
  writeFileSync(config, `import { pluginRoutes } from "./plugin-routes/vite.mjs";\n${text.replace(/\bnitro\(\{/, "...pluginRoutes(), nitro({")}`);
}

/** Whether proxy.ts ran for a page and for the endpoint: the header it sets on what it lets through. */
async function proxied(origin) {
  const page = await fetch(origin + "/");
  await page.arrayBuffer();
  const plugin = await fetch(`${origin}${endpoint}/flow`, { method: "POST", headers: { "x-plugin-run": "1" } });
  await plugin.arrayBuffer();
  return { page: page.headers.get("x-proxy"), plugin: plugin.headers.get("x-proxy") };
}

// What next.config's rules give a response: compared name by name, with how many times the rule's cookie went out.
const ruled = ["x-own", "x-frame-options", "x-content-type-options", "referrer-policy", "strict-transport-security", "content-security-policy", "x-tenant-seen", "x-anonymous", "x-well-known"];
const variants = {
  plain: {},
  tenant: { "x-tenant": "acme" },
  session: { cookie: "session=1" },
};
const probes = [
  { name: "page", path: "/" },
  { name: "route handler", path: "/api/ping" },
  // A method route.ts doesn't export, and OPTIONS: Next.js's route-handler wrapper answers, and the migrated handler as it.
  { name: "route handler POST", path: "/api/ping", method: "POST" },
  { name: "route handler OPTIONS", path: "/api/ping", method: "OPTIONS" },
  { name: "public file", path: "/logo.svg" },
  { name: "unmatched URL", path: "/nope" },
  { name: "plugin route 200", path: `${endpoint}/flow`, method: "POST", headers: { "x-plugin-run": "1" } },
  { name: "plugin route 400", path: `${endpoint}/flow`, method: "POST" },
  { name: "plugin route 404", path: `${endpoint}/flow?missing`, method: "POST", headers: { "x-plugin-run": "1" } },
  { name: "plugin route GET", path: `${endpoint}/flow`, methodHandling: true },
  { name: "plugin route OPTIONS", path: `${endpoint}/flow`, method: "OPTIONS", methodHandling: true },
];
// Served only by the plugin (no Next.js counterpart): the same rules must be on them.
const pluginOnly = [
  { name: "plugin route that throws", path: `${endpoint}/boom`, status: 500 },
  { name: "plugin route that streams", path: `${endpoint}/stream`, status: 200, streamed: true },
];

async function ask(origin, probe, variant) {
  const response = await fetch(origin + probe.path, {
    method: probe.method ?? "GET", redirect: "manual",
    headers: { "accept-encoding": "identity", ...probe.headers, ...variants[variant] },
  });
  await response.arrayBuffer();
  const seen = { status: response.status, cookies: response.headers.getSetCookie().filter((line) => line.split(";")[0] === "seen=1").length };
  for (const name of ruled) seen[name] = response.headers.get(name);
  return { seen, headers: response.headers };
}

async function observe(origin) {
  const rows = {};
  for (const probe of probes) for (const variant of Object.keys(variants)) rows[`${probe.name} (${variant})`] = await ask(origin, probe, variant);
  return rows;
}

function expectRuled(where, seen, variant) {
  assert.deepEqual(
    { ...seen, status: undefined },
    {
      // A rule's value wins over the handler's own for the same name, on Next.js and here.
      status: undefined, cookies: 1, "x-own": "rule",
      "x-frame-options": "DENY", "x-content-type-options": "nosniff", "referrer-policy": "strict-origin-when-cross-origin",
      "strict-transport-security": "max-age=63072000; includeSubDomains", "content-security-policy": "default-src 'self'",
      "x-tenant-seen": variant === "tenant" ? "acme" : null, "x-anonymous": variant === "session" ? null : "yes",
      "x-well-known": where.includes("plugin route") ? "yes" : null,
    },
    `${where}: every matching next.config headers() rule, once`,
  );
}

async function checkMigrated(label, origin, next) {
  const ours = await observe(origin);
  const table = {};
  for (const probe of probes) for (const variant of Object.keys(variants)) {
    const key = `${probe.name} (${variant})`;
    const where = `${label}: ${key}`;
    const mine = ours[key].seen;
    const theirs = next[key].seen;
    table[key] = { next: theirs.status, ours: mine.status, rules: Object.values({ ...mine, status: 0, cookies: 0 }).filter(Boolean).length, cookies: mine.cookies };
    // Next.js's own answer first: two matching failures aren't parity.
    expectRuled(`next: ${key}`, theirs, variant);
    expectRuled(where, mine, variant);
    assert.deepEqual({ ...mine, status: 0 }, { ...theirs, status: 0 }, `${where}: the same rule headers as Next.js`);
    // Who answers a method the endpoint's code doesn't implement differs (README): Next.js's route-handler wrapper
    // on Next.js, the plugin's own handler here. Everything else answers with Next.js's status.
    if (!probe.methodHandling) assert.deepEqual([mine.status, ours[key].headers.get("allow")], [theirs.status, next[key].headers.get("allow")], `${where}: Next.js's status and Allow`);
  }
  console.table(table);
  // The handler's own headers stay the handler's on both: its cookie beside the rule's.
  const own = ours["plugin route 200 (plain)"].headers;
  const nextOwn = next["plugin route 200 (plain)"].headers;
  assert.deepEqual(own.getSetCookie().map((line) => line.split(";")[0]).sort(), nextOwn.getSetCookie().map((line) => line.split(";")[0]).sort(), `${label}: the plugin route's cookie and the rule's`);
  assert.deepEqual(own.getSetCookie().map((line) => line.split(";")[0]).sort(), ["own=1", "seen=1"], `${label}: both cookies, once each`);
  assert.deepEqual(
    [next["route handler POST (plain)"].seen.status, next["route handler OPTIONS (plain)"].seen.status, next["route handler OPTIONS (plain)"].headers.get("allow")],
    [405, 204, "GET, HEAD, OPTIONS"], "next: a route.ts handler's 405 and automatic OPTIONS",
  );
  // Method handling, pinned as what it is. Next.js: its route-handler wrapper answers for the methods the generated
  // route doesn't export. Migrated: the plugin's handler takes every method, as the library wrote it.
  assert.deepEqual(
    [next["plugin route GET (plain)"].seen.status, next["plugin route GET (plain)"].headers.get("allow"), next["plugin route OPTIONS (plain)"].seen.status, next["plugin route OPTIONS (plain)"].headers.get("allow")],
    [405, null, 204, "OPTIONS, POST"], "next: 405 and an automatic OPTIONS from its route-handler wrapper",
  );
  assert.deepEqual([ours["plugin route GET (plain)"].seen.status, ours["plugin route OPTIONS (plain)"].seen.status], [400, 400], `${label}: the plugin's own handler answers every method`);
  for (const probe of pluginOnly) for (const variant of Object.keys(variants)) {
    const where = `${label}: ${probe.name} (${variant})`;
    const { seen } = await ask(origin, probe, variant);
    assert.equal(seen.status, probe.status, `${where}: the plugin's status, untouched`);
    expectRuled(where, seen, variant);
  }
  // Not buffered: the first chunk is out well before the last is written.
  const streamed = await request(origin, `${endpoint}/stream`);
  assert.equal(streamed.body, "first;last", `${label}: the streamed body`);
  assert.ok(streamed.chunks.length >= 2 && streamed.chunks.at(-1).at - streamed.chunks[0].at >= 300, `${label}: the plugin's stream arrives as it's written (${JSON.stringify(streamed.chunks)})`);
  // A matched rule's value a request fills with bytes no response can carry: the request fails, as for a page,
  // and the failure is never cacheable and takes no rule's header.
  const bad = await fetch(`${origin}${endpoint}/flow`, { method: "POST", headers: { "x-plugin-run": "1", cookie: "who=%E6%9D%B1" } });
  await bad.arrayBuffer();
  assert.deepEqual([bad.status, bad.headers.get("cache-control"), bad.headers.get("x-frame-options")], [500, "no-store", null], `${label}: a rule header that can't be sent`);
}

try {
  const nextDir = fixture("next", nextOnly);
  buildNext(nextDir);
  const next = await withBuiltServer(nextDir, { framework: "next", exactNextNetwork: true }, observe);
  // proxy.ts on Next.js runs for the endpoint too (it's a route handler there).
  const nextProxyDir = fixture("next-proxy", { ...nextOnly, "proxy.ts": proxy });
  buildNext(nextProxyDir);
  assert.deepEqual(await withBuiltServer(nextProxyDir, { framework: "next", exactNextNetwork: true }, proxied), { page: "ran", plugin: "ran" }, "next: proxy.ts runs for the page and the endpoint");

  for (const [name, extra] of [["start", {}], ["start-proxy", { "proxy.ts": proxy }]]) {
    const dir = fixture(name, extra);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    migrateFixture(dir);
    registerPlugin(dir);
    run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
    run(dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    await withBuiltServer(dir, { framework: "start" }, async (origin) => {
      await checkMigrated(`${name} built`, origin, next);
      // The difference that stays (README, flagged as plugin-served-routes): the plugin's route is answered before
      // the server entry, so proxy.ts doesn't run for it; next.config's headers() are on it all the same.
      if (extra["proxy.ts"]) assert.deepEqual(await proxied(origin), { page: "ran", plugin: null }, `${name} built: proxy.ts runs for the page, not for the plugin's route`);
    });
    // An isolated .output: nothing of the source tree.
    const copy = mkdtempSync(join(tmpdir(), "next-start-plugin-route-output-"));
    try {
      cpSync(join(dir, ".output"), join(copy, ".output"), { recursive: true });
      await withBuiltServer(copy, { framework: "start" }, (origin) => checkMigrated(`${name} isolated .output`, origin, next));
    } finally {
      rmSync(copy, { recursive: true, force: true });
    }
    if (dev) await withBuiltServer(dir, { framework: "dev" }, (origin) => checkMigrated(`${name} vite dev`, origin, next));
  }
  console.log("plugin-route-headers: ok");
} finally {
  if (!process.env.NEXT_TO_START_KEEP) rmSync(root, { recursive: true, force: true });
  else console.error(`[plugin-route-headers] kept ${root}`);
}
