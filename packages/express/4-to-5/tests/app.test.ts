import assert from "node:assert/strict";
import { test } from "node:test";
import { leftOn, migrates, runOn } from "./harness.ts";

const app = (lines: string, after = "") => `const express = require("express");\nconst app = express();\n${after}${lines}\n`;

test("express.urlencoded() keeps Express 4's extended parsing", () =>
  migrates({ "app.js": app(`app.use(express.urlencoded());`) }, { "app.js": app(`app.use(express.urlencoded({ extended: true }));`) }));
test("express.urlencoded(options) gets extended: true", () =>
  migrates({ "app.js": app(`app.use(express.urlencoded({ limit: "1mb" }));`) }, { "app.js": app(`app.use(express.urlencoded({ extended: true, limit: "1mb" }));`) }));
test("express.urlencoded with extended set is left as written", () =>
  migrates({ "app.js": app(`app.use(express.urlencoded({ extended: false }));`) }, { "app.js": app(`app.use(express.urlencoded({ extended: false }));`) }));
test("express.query() is left for a person", async () => {
  assert.match((await leftOn({ "app.js": app(`app.use(express.query());`) }))[0], /^app\.js:3: express\.query\(\) is gone/);
});
test("express.static.mime is left for a person", async () => {
  assert.match((await leftOn({ "app.js": app(`express.static.mime.define({ "a/b": ["ab"] });`) }))[0], /^app\.js:3: express\.static\.mime is gone/);
});

const reads = `app.get("/", (req, res) => res.json(req.query.filter));`;
test("an app whose handlers read req.query keeps Express 4's extended query parser", () =>
  migrates({ "app.js": app(reads) }, { "app.js": app(reads, `app.set("query parser", "extended");\n`) }));
test("the query parser setting takes the file's quotes", () =>
  migrates(
    { "app.js": `const express = require('express');\nconst app = express();\napp.get('/', (req, res) => res.json(req.query.filter));\n` },
    { "app.js": `const express = require('express');\nconst app = express();\napp.set('query parser', 'extended');\napp.get('/', (req, res) => res.json(req.query.filter));\n` },
  ));
test("an app whose handlers don't read req.query keeps Express 5's parser", () =>
  migrates({ "app.js": app(`app.get("/", (req, res) => res.end());`) }, { "app.js": app(`app.get("/", (req, res) => res.end());`) }));
test("an app gets the query parser for a router it mounts whose handlers read req.query", () =>
  migrates(
    {
      "app.js": app(`app.use("/api", require("./api"));`),
      "api.js": `const router = require("express").Router();\n${reads.replace("app.", "router.")}\nmodule.exports = router;\n`,
    },
    {
      "app.js": app(`app.use("/api", require("./api"));`, `app.set("query parser", "extended");\n`),
      "api.js": `const router = require("express").Router();\n${reads.replace("app.", "router.")}\nmodule.exports = router;\n`,
    },
  ));
test("apps keep the query parser when a (req, res) function registered out of sight reads req.query", () => {
  const node = `module.exports = (RED) => { RED.httpNode.get(config.url, function (req, res) { send(req.query); }); };\n`;
  return migrates({ "app.js": app(""), "node.js": node }, { "app.js": app("", `app.set("query parser", "extended");\n`), "node.js": node });
});
test("app._router becomes app.router", () =>
  migrates({ "app.js": app(`module.exports = app._router;`) }, { "app.js": app(`module.exports = app.router;`) }));
test("a router stack read on an app the model can't trace still becomes .router.stack", () =>
  migrates({ "app.js": app(`const layers = api.httpAdmin._router.stack;`) }, { "app.js": app(`const layers = api.httpAdmin.router.stack;`) }));
test("an app that sets its query parser is left as written", () =>
  migrates({ "app.js": app(`app.set("query parser", "simple");\n${reads}`) }, { "app.js": app(`app.set("query parser", "simple");\n${reads}`) }));
test('the queryParser param "simple" takes Express 5\'s parser', async () => {
  const run = await runOn({ "app.js": app(reads) }, { queryParser: "simple" });
  assert.equal(run.files["app.js"], app(reads));
});

test("an app whose handlers write req.query gets a writable req.query", () =>
  migrates(
    { "app.js": app(`app.get("/", (req, res) => { req.query.page ??= "1"; res.json(req.query); });`) },
    {
      "app.js": app(
        `app.get("/", (req, res) => { req.query.page ??= "1"; res.json(req.query); });`,
        `app.set("query parser", "extended");\n// Express 5 parses req.query again on every read; keep Express 4's writable req.query for the handlers that change it.\napp.use((req, res, next) => {\n  Object.defineProperty(req, "query", { value: req.query, writable: true, enumerable: true, configurable: true });\n  next();\n});\n`,
      ),
    },
  ));
