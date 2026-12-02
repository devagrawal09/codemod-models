import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const HEAD = `const express = require("express");\nconst app = express();\n`;

describe("handlers", () => {
  test("route handlers, middleware, error handlers (four parameters) and param() callbacks are found with their kind", async () => {
    const out = await inStep(
      () => express().findHandlers(parseFile("a.js").root()).map((h) => [h.kind, h.reqNode?.text() ?? null, h.errNode?.text() ?? null]),
      project({ "a.js": `${HEAD}app.use((req, res, next) => next());\napp.get("/", function (request, res) {});\napp.param("id", (req, res, next, id) => next());\napp.use((err, req, res, next) => res.status(500).end());` }),
    );
    assert.deepEqual(out, [["middleware", "req", null], ["route", "request", null], ["param", "req", null], ["error", "req", "err"]]);
  });

  test("a handler defined in another module is found where it is defined, with the route that registers it", async () => {
    const out = await inStep(() => {
      const [h] = express().findHandlers(parseFile("routes.js").root());
      return [h.node.getRoot().filename().split("/").pop(), h.registrationNodes.map((r) => r.text())];
    }, project({
      "routes.js": `const router = require("express").Router();\nconst users = require("./users");\nrouter.get("/users", users.list);\nmodule.exports = router;`,
      "users.js": `exports.list = function (req, res) { res.json([]); };`,
    }));
    assert.deepEqual(out, ["users.js", ['router.get("/users", users.list)']]);
  });

  test("a function typed with express's Request and Response is a handler even when registered out of sight", async () => {
    const out = await inStep(
      () => express().findHandlers(parseFile("a.ts").root()).map((h) => [h.kind, h.resNode?.text()]),
      project({ "a.ts": `import { Request, Response, RequestHandler } from "express";\nexport function show(req: Request, res: Response) {}\nexport const list: RequestHandler = (req, res) => {};\nfunction other(a: string, b: number) {}` }),
    );
    assert.deepEqual(out, [["typed", "res"], ["typed", "res"]]);
  });

  test("an async handler is marked: Express 5 sends its rejections to the error handlers", async () => {
    const out = await inStep(
      () => express().findHandlers(parseFile("a.js").root()).map((h) => h.async),
      project({ "a.js": `${HEAD}app.get("/a", async (req, res) => {});\napp.get("/b", function (req, res) {});\napp.get("/c", async function (req, res) {});` }),
    );
    assert.deepEqual(out, [true, false, true]);
  });

  test("contextOf finds the handler around a node", async () => {
    const out = await inStep(() => {
      const root = parseFile("a.js").root();
      const inner = root.find({ rule: { pattern: "res.send($X)" } })!;
      return express().contextOf(inner)?.kind ?? null;
    }, project({ "a.js": `${HEAD}app.get("/", (req, res) => { [1].forEach(() => res.send("x")); });` }));
    assert.equal(out, "route");
  });
});

describe("request uses", () => {
  const uses = () => {
    const { findHandlers, findRequestUses } = express();
    return findRequestUses(findHandlers(parseFile("a.js").root())[0]).map((u) => [u.member, u.key, u.called, u.written]);
  };

  test("keyed reads give their key", async () => {
    const out = await inStep(uses, project({ "a.js": `${HEAD}app.get("/*splat", (req, res) => { req.params.id; req.query["q"]; req.params.splat; req.body; });` }));
    assert.deepEqual(out, [["params", "id", false, false], ["query", "q", false, false], ["params", "splat", false, false], ["body", null, false, false]]);
  });

  test("calls are marked with their arguments, and writes to the request are marked", async () => {
    const out = await inStep(uses, project({ "a.js": `${HEAD}app.use((req, res, next) => { req.get("host"); req.acceptsCharsets("utf-8"); req.body = {}; req.body.page = 1; next(); });` }));
    assert.deepEqual(out, [["get", null, true, false], ["acceptsCharsets", null, true, false], ["body", null, false, true], ["body", "page", false, true]]);
  });

  test("deleting or incrementing a request value is a write", async () => {
    const out = await inStep(uses, project({ "a.js": `${HEAD}app.use((req, res, next) => { delete req.query.q; req.body.n++; next(); });` }));
    assert.deepEqual(out, [["query", "q", false, true], ["body", "n", false, true]]);
  });

  test("a nested function's own `req` parameter is not the handler's request", async () => {
    const out = await inStep(uses, project({ "a.js": `${HEAD}app.get("/", (req, res) => { req.hostname; others.map((req) => req.ip); });` }));
    assert.deepEqual(out, [["hostname", null, false, false]]);
  });
});

describe("responses", () => {
  const responses = () => {
    const { findHandlers, findResponses } = express();
    return findResponses(findHandlers(parseFile("a.js").root())[0]).map((r) => [r.method, r.status, r.bodyNode?.text() ?? null]);
  };
  const handler = (body: string) => project({ "a.js": `${HEAD}app.get("/", (req, res) => { ${body} });` });

  test("a status() earlier in a chain is the status of the call that sends", async () => {
    assert.deepEqual(await inStep(responses, handler(`res.status(201).set("X", "1").json({ ok: true });`)), [
      ["status", 201, null],
      ["set", 201, null],
      ["json", 201, "{ ok: true }"],
    ]);
  });


  for (const [call, expected] of [
    ["res.sendStatus(204)", ["sendStatus", 204, null]],
    ["res.redirect(301, '/login')", ["redirect", 301, "'/login'"]],
    ["res.redirect('/login')", ["redirect", null, "'/login'"]],
    ["res.sendFile(file, { root })", ["sendFile", null, "file"]],
  ] as const) {
    test(`a call's status and body: ${call}`, async () => {
      assert.deepEqual(await inStep(responses, handler(`${call};`)), [expected]);
    });
  }
});
