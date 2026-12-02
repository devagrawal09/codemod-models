import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { changesOf, errorOf, project } from "./harness.ts";

const HEAD = `import { Hono } from "hono";\nconst app = new Hono();\n`;

describe("edits", () => {
  test("setPath changes a route's path and keeps its quotes", async () => {
    const out = await changesOf(() => {
      const root = parseFile("app.ts").root();
      const m = hono();
      commitChanges(m.setPath(m.findRoutes(root)[0], "/people"));
    }, project({ "app.ts": `${HEAD}app.get('/users', (c) => c.text("x"));` }));
    assert.equal(out["app.ts"], `${HEAD}app.get('/people', (c) => c.text("x"));`);
  });

  test("setPath on a call that reuses the app's last path throws", async () => {
    const error = await errorOf(() => {
      const m = hono();
      m.setPath(m.findRoutes(parseFile("app.ts").root())[1], "/b");
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("x")).post((c) => c.text("y"));` }));
    assert.match(error, /app\.ts:3:\d+: this call has no path argument of its own/);
  });

  test("removeRoute removes a route's statement, or its link in a chain", async () => {
    const out = await changesOf(() => {
      const m = hono();
      const [, b, c] = m.findRoutes(parseFile("app.ts").root());
      commitChanges([...m.removeRoute(b), ...m.removeRoute(c)]);
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("a")).get("/b", (c) => c.text("b"));\napp.get("/c", (c) => c.text("c"));\n` }));
    assert.equal(out["app.ts"], `${HEAD}app.get("/a", (c) => c.text("a"));\n`);
  });

  test("removeRoute throws when the next call in the chain reuses the removed call's path", async () => {
    const error = await errorOf(() => {
      const m = hono();
      m.removeRoute(m.findRoutes(parseFile("app.ts").root())[0]);
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("x")).post((c) => c.text("y"));` }));
    assert.match(error, /reuses the path of the call being removed/);
  });

  test("addRoute adds a route after the app's last call, and a custom method through on()", async () => {
    const out = await changesOf(() => {
      const m = hono();
      const [app] = m.findApps(parseFile("app.ts").root());
      commitChanges([...m.addRoute(app, { method: "post", path: "/b", handler: code(`(c) => c.json({}, 201)`) }), ...m.addRoute(app, { method: "PURGE", path: "/cache", handler: "purge" })]);
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("a"));\nexport default app;\n` }));
    assert.equal(out["app.ts"], `${HEAD}app.get("/a", (c) => c.text("a"));\napp.post("/b", (c) => c.json({}, 201));\napp.on("PURGE", "/cache", purge);\nexport default app;\n`);
  });

  test("addMiddleware chains use(\"*\") right after new Hono() and its basePath when the routes are chained on it", async () => {
    const out = await changesOf(() => {
      const m = hono();
      commitChanges(m.addMiddleware(m.findApps(parseFile("app.ts").root())[0], { handler: "logger()" }));
    }, project({ "app.ts": `import { Hono } from "hono";\nexport default new Hono().basePath("/api").get("/a", (c) => c.text("a"));\n` }));
    assert.equal(out["app.ts"], `import { Hono } from "hono";\nexport default new Hono().basePath("/api").use("*", logger()).get("/a", (c) => c.text("a"));\n`);
  });

  test("addMiddleware throws when the call it would go before reuses the app's current path", async () => {
    const error = await errorOf(() => {
      const m = hono();
      m.addMiddleware(m.findApps(parseFile("app.ts").root())[0], { handler: "logger()" });
    }, project({ "app.ts": `import { Hono } from "hono";\nexport default new Hono().get((c) => c.text("a"));\n` }));
    assert.match(error, /app\.ts:2:\d+: this call reuses the app's current path, which use\(\) would change/);
  });

  test("addMiddleware adds use() right after the app's declaration otherwise, so it runs before every route", async () => {
    const out = await changesOf(() => {
      const m = hono();
      commitChanges(m.addMiddleware(m.findApps(parseFile("app.ts").root())[0], { path: "/admin/*", handler: "auth" }));
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("a"));\n` }));
    assert.equal(out["app.ts"], `${HEAD}app.use("/admin/*", auth);\napp.get("/a", (c) => c.text("a"));\n`);
  });

  test("addMount imports a module's app and mounts it", async () => {
    const out = await changesOf(() => {
      const m = hono();
      commitChanges(m.addMount(m.findApps(parseFile("app.ts").root())[0], { path: "/users", from: "./users", local: "users" }));
    }, project({ "app.ts": `${HEAD}app.get("/a", (c) => c.text("a"));\n` }));
    assert.equal(out["app.ts"], `import { Hono } from "hono";\nimport users from "./users";\nconst app = new Hono();\napp.get("/a", (c) => c.text("a"));\napp.route("/users", users);\n`);
  });
});
