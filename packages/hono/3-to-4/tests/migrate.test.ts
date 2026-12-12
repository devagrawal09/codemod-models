import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { HONO_4, migrates, read, runOn } from "./harness.ts";

const HEAD = `import { Hono } from "hono";\nconst app = new Hono();\n`;

describe("context", () => {
  test("individual helpers still compose into one shared import edit", async () => {
    const { "a.ts": result } = await read(`
      const uses = hono3().findContextUses(root);
      const edits = migration.unique(uses.flatMap(migration.migrateContextUse));
      return root.commitEdits(edits);
    `, {
      "a.ts": `${HEAD}app.get("/a", (c) => c.stream(async (s) => s.write("a")));\napp.get("/b", (c) => c.streamText(async (s) => s.write("b")));\n`,
    });
    assert.match(String(result), /import \{ stream, streamText \} from "hono\/streaming";/);
  });

  test("c.jsonT() becomes c.json()", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.get("/a", (c) => c.jsonT({ ok: true }, 201));\n` },
      { "a.ts": `${HEAD}app.get("/a", (c) => c.json({ ok: true }, 201));\n` },
    );
  });

  test("c.stream() and c.streamText() become hono/streaming's stream(c, cb) and streamText(c, cb), imported once", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.get("/a", (c) => c.stream(async (s) => s.write("a")));\napp.get("/b", (c) => c.streamText(async (s) => s.write("b")));\n` },
      {
        "a.ts": `import { Hono } from "hono";\nimport { stream, streamText } from "hono/streaming";\nconst app = new Hono();\napp.get("/a", (c) => stream(c, async (s) => s.write("a")));\napp.get("/b", (c) => streamText(c, async (s) => s.write("b")));\n`,
      },
    );
  });

  test("c.cookie() and c.req.cookie() become setCookie(c, ...) and getCookie(c, ...) from hono/cookie, and a rewrite inside another composes", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.get("/a", (c) => {\n  c.cookie("seen", c.req.cookie("last") ?? "0", { path: "/" });\n  return c.json(c.req.cookie());\n});\n` },
      {
        "a.ts": `import { Hono } from "hono";\nimport { getCookie, setCookie } from "hono/cookie";\nconst app = new Hono();\napp.get("/a", (c) => {\n  setCookie(c, "seen", getCookie(c, "last") ?? "0", { path: "/" });\n  return c.json(getCookie(c));\n});\n`,
      },
    );
  });

  test("c.runtime becomes getRuntimeKey() from hono/adapter, and c.req.headers and body become c.req.raw's", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.post("/a", (c) => c.text(\`\${c.runtime} \${c.req.headers.get("x")} \${c.req.body === null}\`));\n` },
      {
        "a.ts": `import { Hono } from "hono";\nimport { getRuntimeKey } from "hono/adapter";\nconst app = new Hono();\napp.post("/a", (c) => c.text(\`\${getRuntimeKey()} \${c.req.raw.headers.get("x")} \${c.req.raw.body === null}\`));\n`,
      },
    );
  });

  test("c.stream() given a status or headers is left as it is and reported", async () => {
    const before = `${HEAD}app.get("/a", (c) => c.stream(async (s) => s.write("a"), 201));\n`;
    const run = await runOn({ "a.ts": before });
    assert.equal(run.files["a.ts"], before);
    assert.match(run.logs.map((l) => l.line).join("\n"), /a\.ts:3:\d+: c\.stream\(\) with a status or headers/);
  });

  test("a removed member on something not known to be a context is reported, not rewritten", async () => {
    const before = `${HEAD}const reply = (ctx) => ctx.jsonT({});\napp.get("/a", (c) => reply(c));\n`;
    const run = await runOn({ "a.ts": before });
    assert.equal(run.files["a.ts"], before);
    assert.match(run.logs.map((l) => l.line).join("\n"), /a\.ts:3:\d+: ctx\.jsonT looks like a Hono 3 API that 4 removed/);
  });
});

describe("apps", () => {
  test("app.head() registered nothing, so it is removed, as a statement or as a link in a chain", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.head("/a", (c) => c.body(null));\napp.get("/b", (c) => c.text("b")).head((c) => c.body(null)).post((c) => c.text("p"));\n` },
      { "a.ts": `${HEAD}app.get("/b", (c) => c.text("b")).post((c) => c.text("p"));\n` },
    );
  });

  test("route(path) without an app becomes basePath(path)", async () => {
    await migrates({ "a.ts": `${HEAD}export const v1 = app.route("/v1");\n` }, { "a.ts": `${HEAD}export const v1 = app.basePath("/v1");\n` });
  });

  test("showRoutes() and routerName become hono/dev's showRoutes(app) and getRouterName(app), and handleEvent(e) becomes fetch", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.showRoutes();\nconsole.log(app.routerName);\naddEventListener("fetch", (e) => e.respondWith(app.handleEvent(e)));\n` },
      {
        "a.ts": `import { Hono } from "hono";\nimport { getRouterName, showRoutes } from "hono/dev";\nconst app = new Hono();\nshowRoutes(app);\nconsole.log(getRouterName(app));\naddEventListener("fetch", (e) => e.respondWith(app.fetch(e.request, undefined, e)));\n`,
      },
    );
  });
});

describe("middleware", () => {
  test("use() without a path gets the path Hono 3 registered it at, since Hono 4 would run it for every path", async () => {
    await migrates(
      { "a.ts": `${HEAD}app.use(logger());\napp.get("/posts", list).use(etag());\napp.use("*", cors());\n` },
      { "a.ts": `${HEAD}app.use("/", logger());\napp.get("/posts", list).use("/posts", etag());\napp.use("*", cors());\n` },
    );
  });

  test("on a sub-app with a base path the written path is \"/\" too, since use() paths are relative to the base path", async () => {
    const api = `import { Hono } from "hono";\nconst api = new Hono().basePath("/api");\n`;
    await migrates({ "a.ts": `${api}api.use(auth());\n` }, { "a.ts": `${api}api.use("/", auth());\n` });
  });

  test("each path written out is logged with its file and line, the path Hono 3 ran it on, and \"*\" as the likely intent", async () => {
    const run = await runOn({ "a.ts": `import { Hono } from "hono";\nconst api = new Hono().basePath("/api");\napi.use(auth());\n` });
    assert.deepEqual(run.logs.map((l) => l.line), [
      `a.ts:3:1: use() had no path, so Hono 3 ran it only on "/api"; the migration writes "/" to keep that, and Hono 4 would run it on every path. If every path was meant, change it to "*"`,
    ]);
  });

  test("every route and middleware the app serves is the same after the migration, read by each major's model", async () => {
    const before = `import { Hono } from "hono";\nconst app = new Hono().basePath("/api");\napp.use(logger());\napp.get("/a", (c) => c.text("a")).head((c) => c.body(null)).use(auth).post((c) => c.text("p"));\nconst v1 = app.route("/v1");\nv1.get((c) => c.text("v1"));\nexport default app;\n`;
    const table = (model: string) => `const m = ${model};\nreturn m.routeTable(m.findApps(root)[0]).map((e) => \`\${e.kind} \${e.methods} \${e.paths}\`);`;
    const run = await runOn({ "a.ts": before });
    const after = await read(table("hono4()"), { ...HONO_4, "a.ts": run.files["a.ts"] as string });
    const original = await read(table("hono3()"), { "a.ts": before });
    assert.deepEqual(after, original);
  });
});

describe("adapters and imports", () => {
  test("hono/nextjs becomes hono/vercel, and handle(app, path) becomes handle(new Hono().route(path, app))", async () => {
    await migrates(
      { "a.ts": `import { Hono } from "hono";\nimport { handle } from "hono/nextjs";\nconst app = new Hono();\nexport const GET = handle(app, "/api");\n` },
      { "a.ts": `import { Hono } from "hono";\nimport { handle } from "hono/vercel";\nconst app = new Hono();\nexport const GET = handle(new Hono().route("/api", app));\n` },
    );
  });

  test("LambdaFunctionUrlRequestContext becomes ApiGatewayRequestContextV2, with its uses", async () => {
    await migrates(
      { "a.ts": `import type { LambdaFunctionUrlRequestContext } from "hono/aws-lambda";\ntype Env = { Bindings: { requestContext: LambdaFunctionUrlRequestContext } };\n` },
      { "a.ts": `import type { ApiGatewayRequestContextV2 } from "hono/aws-lambda";\ntype Env = { Bindings: { requestContext: ApiGatewayRequestContextV2 } };\n` },
    );
  });

  test("files that don't import Hono are left alone", async () => {
    const before = `const app = { head: (p) => p };\napp.head("/x");\n`;
    const run = await runOn({ "b.ts": before });
    assert.equal(run.files["b.ts"], before);
  });
});
