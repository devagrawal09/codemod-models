import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const HEAD = `const express = require("express");\nconst app = express();\nconst router = express.Router();\n`;

describe("routes", () => {
  test("reparsing a file at the same route offsets does not reuse the old receiver", async () => {
    const out = await inStep(() => {
      const model = express();
      const first = parseFile("a.js").root();
      const second = parse(
        { path: "a.js", text: first.text().replace('require("express")', 'require("another")') },
        { language: "javascript" },
      ).root();
      return [model.findRoutes(first).length, model.findRoutes(second).length];
    }, project({ "a.js": 'const express = require("express");\nexpress().get("/", handler);' }));
    assert.deepEqual(out, [1, 0]);
  });

  test("a route has its method, paths and handlers, with route-level middleware before the handler", async () => {
    const out = await inStep(() => {
      const [r] = express().findRoutes(parseFile("a.js").root());
      return [r.method, r.paths, r.middlewareNodes.map((n) => n.text()), r.handlerNode?.text()];
    }, project({ "a.js": `${HEAD}app.post("/users/:id", auth, [validate, log], save);` }));
    assert.deepEqual(out, ["POST", ["/users/:id"], ["auth", "validate", "log"], "save"]);
  });

  test("every HTTP method and all are routes, on apps and routers", async () => {
    const out = await inStep(
      () => express().findRoutes(parseFile("a.js").root()).map((r) => `${r.method} ${r.methodName}`),
      project({ "a.js": `${HEAD}app.get("/", h);\nrouter.all("/", h);\nrouter.propfind("/", h);\napp["m-search"]("/", h);` }),
    );
    assert.deepEqual(out, ["GET get", "ALL all", "PROPFIND propfind", "M-SEARCH m-search"]);
  });

  test("app.get(name) with one argument reads a setting and is not a route", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("a.js").root()).length, project({ "a.js": `${HEAD}const env = app.get("env");` }));
    assert.equal(out, 0);
  });

  test("route(path) chains register each method on the route's path", async () => {
    const out = await inStep(
      () => express().findRoutes(parseFile("a.js").root()).map((r) => [r.method, r.paths?.[0], r.routeNode?.text().slice(0, 20)]),
      project({ "a.js": `${HEAD}router.route("/books/:id").get(show).put(update);` }),
    );
    assert.deepEqual(out, [["GET", "/books/:id", 'router.route("/books'], ["PUT", "/books/:id", 'router.route("/books']]);
  });

  test("chained registrations on an app all land on it", async () => {
    const out = await inStep(
      () => express().findRoutes(parseFile("a.js").root()).map((r) => r.appNode?.text()),
      project({ "a.js": `const express = require("express");\nconst app = express().use(log).get("/a", a);\napp.set("x", 1).post("/b", b);` }),
    );
    assert.deepEqual(out, ["express()", "express()"]);
  });

  test("an array path gives every path; a RegExp or computed path gives null", async () => {
    const out = await inStep(
      () => express().findRoutes(parseFile("a.js").root()).map((r) => r.paths),
      project({ "a.js": `${HEAD}const BASE = "/b";\napp.get(["/a", BASE], h);\napp.get(/^\\/c/, h);\napp.get(prefix + "/d", h);` }),
    );
    assert.deepEqual(out, [["/a", "/b"], null, null]);
  });

  test("calls on something that is not an app or router are not routes", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("a.js").root()).length, project({ "a.js": `${HEAD}const map = new Map();\nmap.get("/a", 1);\naxios.post("/b", body);` }));
    assert.equal(out, 0);
  });
});

describe("middleware and mounts", () => {
  test("use() without a path applies at `/`; with a path, at that path", async () => {
    const out = await inStep(
      () => express().findMiddleware(parseFile("a.js").root()).map((m) => [m.path, m.handlerNodes.map((n) => n.text())]),
      project({ "a.js": `${HEAD}app.use(express.json(), cors());\napp.use("/admin", [auth, audit]);` }),
    );
    assert.deepEqual(out, [["/", ["express.json()", "cors()"]], ["/admin", ["auth", "audit"]]]);
  });

  test("a router passed to use() is a mount, not middleware, resolved in its own file", async () => {
    const out = await inStep(() => {
      const root = parseFile("app.js").root();
      const { findMounts, findMiddleware } = express();
      return [findMounts(root).map((m) => [m.path, m.subAppNode.getRoot().filename().split("/").pop()]), findMiddleware(root).length];
    }, project({
      "app.js": `const express = require("express");\nconst app = express();\napp.use("/api", require("./api"));`,
      "api.js": `const router = require("express").Router();\nmodule.exports = router;`,
    }));
    assert.deepEqual(out, [[["/api", "api.js"]], 0]);
  });

  test("param() records its names as written and its callback", async () => {
    const out = await inStep(
      () => express().findParams(parseFile("a.js").root()).map((p) => [p.names, p.handlerNode?.text()]),
      project({ "a.js": `${HEAD}app.param("id", load);\napp.param(["a", "b"], both);` }),
    );
    assert.deepEqual(out, [[["id"], "load"], [["a", "b"], "both"]]);
  });

  test("settings calls are read with their name and value", async () => {
    const out = await inStep(
      () => express().findSettings(parseFile("a.js").root()).map((s) => [s.method, s.name, s.valueNode?.text() ?? null]),
      project({ "a.js": `${HEAD}app.set("view engine", "pug");\napp.enable("trust proxy");\nif (app.get("env") === "test") {}\napp.engine("html", render);` }),
    );
    assert.deepEqual(out, [["set", "view engine", '"pug"'], ["enable", "trust proxy", null], ["get", "env", null], ["engine", "html", "render"]]);
  });

  test("listen() and createServer(app) are where the app is served", async () => {
    const out = await inStep(
      () => express().findServers(parseFile("a.js").root()).map((s) => [s.kind, s.portNode?.text() ?? null]),
      project({ "a.js": `${HEAD}const http = require("http");\napp.listen(3000);\nhttp.createServer(app).listen(8080);` }),
    );
    assert.deepEqual(out, [["listen", "3000"], ["createServer", null]]);
  });
});

describe("inferApps", () => {
  const file = `module.exports = (args) => {\n  args.app.get("/a", (req, res) => res.end());\n  args.app.use(express.json());\n  args.client.get("/b", { timeout: 1 });\n};`;

  test("registrations on an app passed in untyped are found when inferApps is on, by their shape", async () => {
    const out = await inStep(
      () => express({ inferApps: true }).findRoutes(parseFile("a.js").root()).map((r) => [r.method, r.paths, r.appNode]),
      project({ "a.js": `const express = require("express");\n${file}` }),
    );
    assert.deepEqual(out, [["GET", ["/a"], null]]);
  });

  test("use() with a path starting with / is middleware whatever it mounts", async () => {
    const out = await inStep(
      () => express({ inferApps: true }).findMiddleware(parseFile("a.js").root()).map((m) => m.path),
      project({ "a.js": `const express = require("express");\nmodule.exports = (args) => {\n  args.app.use("/p/:pad", limiter);\n  args.client.use(plugin);\n};` }),
    );
    assert.deepEqual(out, ["/p/:pad"]);
  });

  test("calls with a key that isn't a path, or an error-first callback, are not routes", async () => {
    const out = await inStep(
      () => express({ inferApps: true }).findRoutes(parseFile("a.js").root()).length,
      project({ "a.js": `const express = require("express");\nmodule.exports = (ctx) => {\n  ctx.flow.get("$parent.K", (err, value) => {});\n  ctx.cache.get("/k", (err, value) => {});\n};` }),
    );
    assert.equal(out, 0);
  });

  test("they are not found by default", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("a.js").root()).length, project({ "a.js": `const express = require("express");\n${file}` }));
    assert.equal(out, 0);
  });
});
