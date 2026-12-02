import assert from "node:assert/strict";
import { test } from "node:test";
import { leftOn, migrates } from "./harness.ts";

const app = (lines: string) => `const express = require("express");\nconst app = express();\n${lines}\n`;
const route = (body: string) => app(`app.get("/", (req, res) => ${body});`);
const same = (body: string) => () => migrates({ "app.js": route(body) }, { "app.js": route(body) });
const rewrites = (before: string, after: string) => () => migrates({ "app.js": route(before) }, { "app.js": route(after) });

// Request
test("req.param(name) reads params, then body, then query, as Express 4 did", rewrites(`res.send(req.param("id"))`, `res.send(req.params.id ?? req.body?.id ?? req.query.id)`));
test("req.param(name, fallback) ends with the fallback", rewrites(`res.send(req.param("id", 0))`, `res.send(req.params.id ?? req.body?.id ?? req.query.id ?? 0)`));
test("req.param with a name that isn't an identifier reads by index", rewrites(`res.send(req.param("user-id"))`, `res.send(req.params["user-id"] ?? req.body?.["user-id"] ?? req.query["user-id"])`));
test("req.param with a variable name reads by index", rewrites(`res.send(req.param(key))`, `res.send(req.params[key] ?? req.body?.[key] ?? req.query[key])`));
test("req.param inside a larger expression is grouped", rewrites(`res.send("id " + req.param("id"))`, `res.send("id " + (req.params.id ?? req.body?.id ?? req.query.id))`));
test("the singular accepts methods take their plural names", rewrites(`res.send([req.acceptsCharset("utf-8"), req.acceptsEncoding("gzip"), req.acceptsLanguage("en")])`, `res.send([req.acceptsCharsets("utf-8"), req.acceptsEncodings("gzip"), req.acceptsLanguages("en")])`));
test("req.host becomes req.hostname, which is what Express 4's req.host returned", rewrites(`res.send(req.host)`, `res.send(req.hostname)`));
test("reads of req.body's keys allow an undefined body, which Express 5 leaves when no parser ran", rewrites(`res.send(req.body.name + req.body["last-name"])`, `res.send(req.body?.name + req.body?.["last-name"])`));
test("reads already behind a req.body check stay as they are", same(`{ if (req.body) res.send(req.body.name); else res.send(req.body && req.body.age); }`));
test("req.params.hasOwnProperty becomes Object.hasOwn, since Express 5's req.params has no prototype", rewrites(`res.send(req.params.hasOwnProperty("id"))`, `res.send(Object.hasOwn(req.params, "id"))`));
test("writes to req.body's keys are left as written", same(`{ req.body.seen = true; res.end(); }`));
test("a renamed req is kept", () =>
  migrates({ "app.js": app(`app.get("/", (request, response) => response.send(request.param("id")));`) }, { "app.js": app(`app.get("/", (request, response) => response.send(request.params.id ?? request.body?.id ?? request.query.id));`) }));

// Response
test("res.json(body, status) sets the status first", rewrites(`res.json({ ok: true }, 201)`, `res.status(201).json({ ok: true })`));
test("res.send(status, body) sets the status first", rewrites(`res.send(404, "missing")`, `res.status(404).send("missing")`));
test("res.send(body, status) with a body of unknown type and a number status sets the status first", rewrites(`res.send(page(), 200)`, `res.status(200).send(page())`));
test("res.send(status) sends the status, as Express 4 did", rewrites(`res.send(500)`, `res.sendStatus(500)`));
test("res.redirect(url, status) takes the status first", rewrites(`res.redirect("/login", 301)`, `res.redirect(301, "/login")`));
test('res.redirect("back") goes to the Referrer header, or /', rewrites(`res.redirect("back")`, `res.redirect(req.get("Referrer") || "/")`));
test('res.location("back") goes to the Referrer header, or /', rewrites(`res.location("back").end()`, `res.location(req.get("Referrer") || "/").end()`));
test('"back" in a handler whose req is destructured reads res.req', () =>
  migrates({ "app.js": app(`app.use(({ path }, res) => res.redirect("back"));`) }, { "app.js": app(`app.use(({ path }, res) => res.redirect(res.req.get("Referrer") || "/"));`) }));
test("res.sendfile becomes sendFile with the path resolved, as sendfile resolved it", () =>
  migrates({ "app.js": route(`res.sendfile("public/a.txt")`) }, { "app.js": `const express = require("express");\nconst path = require("path");\nconst app = express();\napp.get("/", (req, res) => res.sendFile(path.resolve("public/a.txt")));\n` }));
test("res.sendfile of a wildcard resolves the joined segments", () =>
  migrates(
    { "app.js": `const express = require("express");\nconst app = express();\napp.get("/files/*", (req, res) => res.sendfile(req.params[0], done));\n` },
    { "app.js": `const express = require("express");\nconst path = require("path");\nconst app = express();\napp.get("/files/{*splat}", (req, res) => res.sendFile(path.resolve(req.params.splat?.join("/") ?? ""), done));\n` },
  ));
test("res.sendfile with a root option keeps its path", rewrites(`res.sendfile("a.txt", { root: dir })`, `res.sendFile("a.txt", { root: dir })`));
test("an ES module imports path for sendFile", () =>
  migrates(
    { "app.mjs": `import express from "express";\nconst app = express();\napp.get("/", (req, res) => res.sendfile("a.txt"));\n` },
    { "app.mjs": `import express from "express";\nimport path from "path";\nconst app = express();\napp.get("/", (req, res) => res.sendFile(path.resolve("a.txt")));\n` },
  ));
test("calls Express 5 reads the same way are left as written", same(`res.status(201).json({ ok: true })`));
test("res.send with two arguments whose types aren't known is left for a person", async () => {
  const left = await leftOn({ "app.js": route(`res.send(a, b)`) });
  assert.deepEqual(left, ["app.js:3: res.send() with two arguments whose types aren't known; Express 5 takes res.status(status).send(body)"]);
});

// Registration
test("app.del becomes app.delete", () =>
  migrates({ "app.js": app(`app.del("/x", (req, res) => res.end());`) }, { "app.js": app(`app.delete("/x", (req, res) => res.end());`) }));
test("param() names lose their leading colon", () =>
  migrates({ "app.js": app(`app.param(":id", (req, res, next, id) => next());`) }, { "app.js": app(`app.param("id", (req, res, next, id) => next());`) }));
test("param(fn), which Express 5 removed, is left for a person", async () => {
  const left = await leftOn({ "app.js": app(`app.param((name, fn) => fn);`) });
  assert.equal(left.length, 1);
  assert.match(left[0], /^app\.js:3: .*Express 5 removed param\(fn\)/);
});
test("param callbacks are migrated like handlers", () =>
  migrates({ "app.js": app(`app.param("id", (req, res, next, id) => { req.user = req.param("u"); next(); });`) }, { "app.js": app(`app.param("id", (req, res, next, id) => { req.user = req.params.u ?? req.body?.u ?? req.query.u; next(); });`) }));
test("error handlers are migrated with req as their second parameter", () =>
  migrates({ "app.js": app(`app.use((err, req, res, next) => res.send(500, req.host));`) }, { "app.js": app(`app.use((err, req, res, next) => res.status(500).send(req.hostname));`) }));
