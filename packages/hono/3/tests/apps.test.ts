import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { errorOf, inStep, project } from "./harness.ts";

describe("apps", () => {
  test("a new Hono() is an app with its name, Env type and options", async () => {
    const out = await inStep(() => {
      const [app] = hono().findApps(parseFile("app.ts").root());
      return [app.nameNode?.text(), app.envTypeNode?.text(), app.optionsNode?.text()];
    }, project({ "app.ts": `import { Hono } from "hono";\ntype Env = { Variables: { user: string } };\nconst app = new Hono<Env>({ strict: false });` }));
    assert.deepEqual(out, ["app", "Env", "{ strict: false }"]);
  });

  test("basePath chained onto new Hono() is the app's base path", async () => {
    const out = await inStep(
      () => hono().findApps(parseFile("app.ts").root()).map((a) => a.basePath),
      project({ "app.ts": `import { Hono } from "hono";\nconst a = new Hono().basePath("/api").basePath("v1");\nconst b = new Hono();` }),
    );
    assert.deepEqual(out, ["/api/v1", "/"]);
  });

  test("an app's export name is read from export default, a named export or an export list", async () => {
    const out = await inStep(
      () => ["a.ts", "b.ts", "c.ts"].map((f) => hono().findApps(parseFile(f).root())[0].exportName),
      project({
        "a.ts": `import { Hono } from "hono";\nexport default new Hono().get("/", (c) => c.text("a"));`,
        "b.ts": `import { Hono } from "hono";\nexport const api = new Hono();`,
        "c.ts": `import { Hono } from "hono";\nconst app = new Hono();\nexport { app as server };`,
      }),
    );
    assert.deepEqual(out, ["default", "api", "server"]);
  });

  test("Hono is recognized through an alias or a namespace import, and a local class named Hono is not Hono's", async () => {
    const out = await inStep(
      () => ["a.ts", "b.ts", "c.ts"].map((f) => hono().findApps(parseFile(f).root()).length),
      project({
        "a.ts": `import { Hono as Server } from "hono";\nconst app = new Server();`,
        "b.ts": `import * as H from "hono";\nconst app = new H.Hono();`,
        "c.ts": `class Hono {}\nconst app = new Hono();`,
      }),
    );
    assert.deepEqual(out, [1, 1, 0]);
  });

  test("appOf follows a name imported from another file to its new Hono()", async () => {
    const out = await inStep(() => {
      const root = parseFile("main.ts").root();
      const arg = root.find("serve($A)")!.getMatch("A")!;
      const app = hono().appOf(arg);
      return [app?.node.getRoot().filename().endsWith("users.ts"), app?.basePath];
    }, project({
      "users.ts": `import { Hono } from "hono";\nconst users = new Hono().basePath("/users");\nexport default users;`,
      "main.ts": `import users from "./users";\nserve(users);`,
    }));
    assert.deepEqual(out, [true, "/users"]);
  });

  test("a call of a function that returns an app is that app, and route() mounts it", async () => {
    const out = await inStep(() => {
      const m = hono();
      return m.findMounts(parseFile("main.ts").root()).map((x) => [x.path, m.routeTable(m.appOf(x.subAppNode!)!).map((e) => e.paths?.[0])]);
    }, project({
      "callback.ts": `import { Hono } from "hono";\nexport function callback(provider: string) {\n  const app = new Hono();\n  app.get("/callback", (c) => c.text(provider));\n  return app;\n}`,
      "main.ts": `import { Hono } from "hono";\nimport { callback } from "./callback";\nconst app = new Hono();\napp.route("/slack", callback("slack"));`,
    }));
    assert.deepEqual(out, [["/slack", ["/callback"]]]);
  });
});

describe("adapters", () => {
  test("a platform handle(), export default app and app.fetch passed on are how an app is served", async () => {
    const out = await inStep(
      () => hono().findAdapters(parseFile("app.ts").root()).map((a) => [a.kind, a.platform, !!a.appNode]),
      project({
        "app.ts": `import { Hono } from "hono";\nimport { handle } from "hono/vercel";
const app = new Hono();
export const GET = handle(app);
serve({ fetch: app.fetch });
export default app;`,
      }),
    );
    assert.deepEqual(out, [["handle", "vercel", true], ["fetch", null, true], ["export", null, true]]);
  });

  test("hono/nextjs and hono/cloudflare-pages handle() give the sub path they serve the app under", async () => {
    const out = await inStep(
      () => hono().findAdapters(parseFile("app.ts").root()).map((a) => [a.platform, a.pathNode?.text() ?? null]),
      project({
        "app.ts": `import { Hono } from "hono";\nimport { handle } from "hono/nextjs";\nimport { handle as pages } from "hono/cloudflare-pages";
const app = new Hono();
export const GET = handle(app, "/api");
export const onRequest = pages(app);`,
      }),
    );
    assert.deepEqual(out, [["nextjs", `"/api"`], ["cloudflare-pages", null]]);
  });
});

describe("other app members", () => {
  test("head(), route(path) without an app, showRoutes, routerName, handleEvent and fire are the app's other uses", async () => {
    const out = await inStep(
      () => hono().findAppUses(parseFile("app.ts").root()).map((u) => [u.member, !!u.callNode, u.argNodes.length]),
      project({
        "app.ts": `import { Hono } from "hono";
const app = new Hono();
app.get("/a", (c) => c.text("a")).head("/a", (c) => c.body(null));
const v1 = app.route("/v1");
app.route("/v2", v1);
app.showRoutes();
console.log(app.routerName);
addEventListener("fetch", (e) => e.respondWith(app.handleEvent(e)));
app.fire();`,
      }),
    );
    assert.deepEqual(out, [["head", true, 2], ["route", true, 1], ["showRoutes", true, 0], ["routerName", false, 0], ["handleEvent", true, 1], ["fire", true, 0]]);
  });
});

describe("versions", () => {
  test("a file declaring hono ^3 is read", async () => {
    const out = await inStep(() => hono().findApps(parseFile("a.ts").root()).length, project({ "a.ts": `export {};` }));
    assert.equal(out, 0);
  });

  test("a file declaring hono ^4 fails, naming the file, its range and checkVersion", async () => {
    const error = await errorOf(() => hono().findApps(parseFile("a.ts").root()), project({ "a.ts": `export {};` }, "^4.6.0"));
    assert.match(error, /a\.ts: this model reads Hono 3, but .*declares hono \^4\.6\.0; pass hono\(\{ checkVersion: false \}\)/);
  });

  test("checkVersion: false reads a file on another major", async () => {
    const out = await inStep(() => hono({ checkVersion: false }).findApps(parseFile("a.ts").root()).length, project({ "a.ts": `import { Hono } from "hono";\nnew Hono();` }, "^4.6.0"));
    assert.equal(out, 1);
  });

  test("an unknown option throws", async () => {
    const error = await errorOf(() => hono({ strict: true } as never), project({}));
    assert.match(error, /hono\(\): unknown option `strict`/);
  });
});
