import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const HEAD = `import { Hono } from "hono";\nconst app = new Hono().basePath("/api");\n`;

/** Each route in `app.ts` as `[methods, paths, fullPaths]`. */
async function routes(body: string) {
  return inStep(
    () => hono().findRoutes(parseFile("app.ts").root()).map((r) => [r.methods, r.paths, r.fullPaths]),
    project({ "app.ts": body }),
  );
}

describe("routes", () => {
  const cases: [string, string, unknown][] = [
    ["a method call is a route with its upper-case method, path and full path", `app.get("/users", (c) => c.text("x"));`, [[["GET"], ["/users"], ["/api/users"]]]],
    ["all() routes every method", `app.all("/any", (c) => c.text("x"));`, [[["ALL"], ["/any"], ["/api/any"]]]],
    ["a chained call with no path reuses the path before it", `app.get("/a", (c) => c.text("x")).post((c) => c.text("y"));`, [[["GET"], ["/a"], ["/api/a"]], [["POST"], ["/a"], ["/api/a"]]]],
    ["a call with no path in a later statement reuses the app's last path", `app.get("/a", (c) => c.text("x"));\napp.delete((c) => c.text("y"));`, [[["GET"], ["/a"], ["/api/a"]], [["DELETE"], ["/a"], ["/api/a"]]]],
    ["a first call with no path routes /", `app.get((c) => c.text("x"));`, [[["GET"], ["/"], ["/api"]]]],
    ["on() takes lists of methods and paths, and custom methods", `app.on(["GET", "purge"], ["/a", "/b"], (c) => c.text("x"));`, [[["GET", "PURGE"], ["/a", "/b"], ["/api/a", "/api/b"]]]],
    ["a path in a const is read", `const PATH = "/users";\napp.get(PATH, (c) => c.text("x"));`, [[["GET"], ["/users"], ["/api/users"]]]],
    ["a path built at runtime is not static", "app.get(`/${prefix}/x`, (c) => c.text(\"x\"));", [[["GET"], null, null]]],
    ["a basePath clone's routes carry its base path", `const v1 = app.basePath("/v1");\nv1.get("/x", (c) => c.text("x"));`, [[["GET"], ["/x"], ["/api/v1/x"]]]],
    ["route(path) without an app is a base path, like basePath()", `const v1 = app.route("/v1");\nv1.get("/x", (c) => c.text("x"));`, [[["GET"], ["/x"], ["/api/v1/x"]]]],
    ["head() registers nothing (GET answers HEAD) and leaves the path as it was", `app.get("/a", (c) => c.text("x"));\napp.head("/b", (c) => c.body(null));\napp.post((c) => c.text("y"));`, [[["GET"], ["/a"], ["/api/a"]], [["POST"], ["/a"], ["/api/a"]]]],
  ];
  for (const [name, body, expected] of cases) {
    test(name, async () => assert.deepEqual(await routes(HEAD + body), expected));
  }

  test("handlers before the last are the route's middleware", async () => {
    const out = await inStep(() => {
      const [r] = hono().findRoutes(parseFile("app.ts").root());
      return [r.middlewareNodes.map((n) => n.text()), r.handlerNode?.text()];
    }, project({ "app.ts": `${HEAD}app.post("/posts", auth, validate, (c) => c.text("ok"));` }));
    assert.deepEqual(out, [["auth", "validate"], `(c) => c.text("ok")`]);
  });

  test("routes on a parameter typed Hono are routes with no app", async () => {
    const out = await inStep(
      () => hono().findRoutes(parseFile("app.ts").root()).map((r) => [r.appNode, r.paths, r.basePath]),
      project({ "app.ts": `import type { Hono } from "hono";\nexport function register(app: Hono) {\n  app.get("/x", (c) => c.text("x"));\n}` }),
    );
    assert.deepEqual(out, [[null, ["/x"], null]]);
  });

  test("a method call on something that is not a Hono app is not a route", async () => {
    const out = await routes(`import { Hono } from "hono";\nconst map = new Map();\nmap.get("/x");\nrouter.get("/y", h);`);
    assert.deepEqual(out, []);
  });
});

describe("middleware, mounts and error handlers", () => {
  test("use() with no path registers at the app's current path, \"/\" at first, not every path", async () => {
    const out = await inStep(
      () => hono().findMiddleware(parseFile("app.ts").root()).map((m) => [m.path, m.fullPath, m.handlerNodes.length]),
      project({ "app.ts": `${HEAD}app.use(logger(), cors());\napp.use("/admin/*", auth);\napp.get("/posts", list).use(etag());` }),
    );
    assert.deepEqual(out, [["/", "/api", 2], ["/admin/*", "/api/admin/*", 1], ["/posts", "/api/posts", 1]]);
  });

  test("route() mounts a sub-app resolved across files, and mount() mounts another framework's fetch", async () => {
    const out = await inStep(
      () => hono().findMounts(parseFile("app.ts").root()).map((m) => [m.kind, m.fullPath, m.subAppNode?.getRoot().filename().endsWith("users.ts") ?? null]),
      project({
        "users.ts": `import { Hono } from "hono";\nexport const users = new Hono();`,
        "app.ts": `${HEAD}import { users } from "./users";\napp.route("/users", users);\napp.mount("/legacy", legacy.fetch);`,
      }),
    );
    assert.deepEqual(out, [["route", "/api/users", true], ["mount", "/api/legacy", null]]);
  });

  test("route(path) without an app is not a mount", async () => {
    const out = await inStep(() => hono().findMounts(parseFile("app.ts").root()).length, project({ "app.ts": `${HEAD}const v1 = app.route("/v1");` }));
    assert.equal(out, 0);
  });

  test("onError and notFound are the app's error handlers", async () => {
    const out = await inStep(
      () => hono().findErrorHandlers(parseFile("app.ts").root()).map((e) => [e.kind, !!e.appNode]),
      project({ "app.ts": `${HEAD}app.onError((err, c) => c.text("bad", 500)).notFound((c) => c.text("none", 404));` }),
    );
    assert.deepEqual(out, [["onError", true], ["notFound", true]]);
  });
});
