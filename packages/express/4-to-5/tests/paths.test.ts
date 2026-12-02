import assert from "node:assert/strict";
import { test } from "node:test";
import { leftOn, migrates } from "./harness.ts";

const app = (lines: string) => `const express = require("express");\nconst app = express();\n${lines}\n`;

test("a trailing `*` becomes a named wildcard, and its req.params[0] reads join the segments", () =>
  migrates(
    { "app.js": app(`app.get("/files/*", (req, res) => res.send(req.params[0]));`) },
    { "app.js": app(`app.get("/files/{*splat}", (req, res) => res.send(req.params.splat?.join("/") ?? ""));`) },
  ));

test("`*` alone matches every path, and its read keeps Express 4's leading slash", () =>
  migrates(
    { "app.js": app(`app.get("*", (req, res) => res.send(req.params[0]));`) },
    { "app.js": app(`app.get("/{*splat}", (req, res) => res.send("/" + (req.params.splat?.join("/") ?? "")));`) },
  ));

test("a read inside a larger expression is grouped", () =>
  migrates(
    { "app.js": app(`app.get("/f/*", (req, res) => res.send("got " + req.params[0]));`) },
    { "app.js": app(`app.get("/f/{*splat}", (req, res) => res.send("got " + (req.params.splat?.join("/") ?? "")));`) },
  ));

test("an optional param becomes an optional group", () =>
  migrates(
    { "app.js": app(`app.get("/user/:id?", (req, res) => res.send(req.params.id));`) },
    { "app.js": app(`app.get("/user{/:id}", (req, res) => res.send(req.params.id));`) },
  ));

test("an optional param after a dot keeps the dot in its group", () =>
  migrates({ "app.js": app(`app.get("/file.:ext?", (req, res) => res.end());`) }, { "app.js": app(`app.get("/file{.:ext}", (req, res) => res.end());`) }));

test("an optional character becomes an optional group", () =>
  migrates({ "app.js": app(`app.get("/ab?cd", (req, res) => res.end());`) }, { "app.js": app(`app.get("/a{b}cd", (req, res) => res.end());`) }));

test("`:name(*)` becomes a named wildcard, and its reads by name and by number join the segments", () =>
  migrates(
    { "app.js": app(`app.get("/static/:file(*)", (req, res) => res.send(req.params.file + req.params[0]));`) },
    { "app.js": app(`app.get("/static/{*file}", (req, res) => res.send((req.params.file?.join("/") ?? "") + (req.params.file?.join("/") ?? "")));`) },
  ));

test("a param restricted by a regex becomes the RegExp Express 4 matched, with a named group for the param", () =>
  migrates(
    { "app.js": app(`app.get("/user/:id(\\\\d+)", (req, res) => res.send(req.params.id));`) },
    { "app.js": app(`app.get(/^\\/user(?:\\/(?<id>\\d+))\\/?$/i, (req, res) => res.send(req.params.id));`) },
  ));

test("a param whose regex matches any text becomes a named wildcard", () =>
  migrates(
    { "app.js": app(`app.get("/tests/:file([\\\\d\\\\D]{0,})", (req, res) => res.send(req.params.file));`) },
    { "app.js": app(`app.get("/tests/{*file}", (req, res) => res.send(req.params.file?.join("/") ?? ""));`) },
  ));

test("in TypeScript that targets before ES2018, the RegExp is built with new RegExp, which tsc doesn't check for named groups", () =>
  migrates(
    {
      "tsconfig.json": JSON.stringify({ compilerOptions: { target: "es6" } }),
      "app.ts": `import express from "express";\nconst app = express();\napp.get("/user/:id(\\\\d+)", (req, res) => res.send(req.params.id));\n`,
    },
    { "app.ts": `import express from "express";\nconst app = express();\napp.get(new RegExp("^/user(?:/(?<id>\\\\d+))/?$", "i"), (req, res) => res.send(req.params.id));\n` },
  ));

test("use() paths become RegExps that match a prefix", () =>
  migrates(
    { "app.js": app(`app.use("/v:n(\\\\d+)", (req, res, next) => next());`) },
    { "app.js": app(`app.use(/^\\/v(?:(?<n>\\d+))\\/?(?=\\/|$)/i, (req, res, next) => next());`) },
  ));

test("a wildcard route whose handler reads req.params whole becomes a RegExp, keeping req.params[0]", () =>
  migrates(
    { "app.js": app(`app.get("/files/*", (req, res) => res.json(req.params));`) },
    { "app.js": app(`app.get(/^\\/files\\/(.*)\\/?$/i, (req, res) => res.json(req.params));`) },
  ));

test("a wildcard read through req.param() becomes a RegExp, keeping req.params.file a string", () =>
  migrates(
    { "app.js": app(`app.get("/d/:file(*)", (req, res) => res.send(req.param("file")));`) },
    { "app.js": app(`app.get(/^\\/d(?:\\/(?<file>(.*)))\\/?$/i, (req, res) => res.send(req.params.file ?? req.body?.file ?? req.query.file));`) },
  ));

test("destructuring unchanged keys from req.params doesn't stop a string path", () =>
  migrates(
    { "app.js": app(`app.get("/u/:id/*", (req, res) => { const { id } = req.params; res.send(id + req.params[0]); });`) },
    { "app.js": app(`app.get("/u/:id/{*splat}", (req, res) => { const { id } = req.params; res.send(id + (req.params.splat?.join("/") ?? "")); });`) },
  ));

test("each path of an array is rewritten", () =>
  migrates(
    { "app.js": app(`app.get(["/a/:x?", "/b"], (req, res) => res.end());`) },
    { "app.js": app(`app.get(["/a{/:x}", "/b"], (req, res) => res.end());`) },
  ));

test("paths Express 5 reads the same way are left as written", () =>
  migrates({ "app.js": app(`app.get('/users/:id/posts', (req, res) => res.end());`) }, { "app.js": app(`app.get('/users/:id/posts', (req, res) => res.end());`) }));

test("a path keeps its quotes", () =>
  migrates({ "app.js": app(`app.get('/user/:id?', (req, res) => res.end());`) }, { "app.js": app(`app.get('/user{/:id}', (req, res) => res.end());`) }));

test("a handler in another file gets its reads rewritten", () =>
  migrates(
    {
      "app.js": app(`const { show } = require("./handlers");\napp.get("/files/*", show);`),
      "handlers.js": `exports.show = (req, res) => res.send(req.params[0]);\n`,
    },
    {
      "app.js": app(`const { show } = require("./handlers");\napp.get("/files/{*splat}", show);`),
      "handlers.js": `exports.show = (req, res) => res.send(req.params.splat?.join("/") ?? "");\n`,
    },
  ));

test("reads in a function the handler hands req to are rewritten", () =>
  migrates(
    {
      "app.js": app(`const { serve } = require("./serve");\napp.all("/static/:file(*)", serve);`),
      "serve.js": `const read = async (req, res) => res.send(req.params.file);\nexports.serve = (req, res, next) => read(req, res).catch(next);\n`,
    },
    {
      "app.js": app(`const { serve } = require("./serve");\napp.all("/static/{*file}", serve);`),
      "serve.js": `const read = async (req, res) => res.send(req.params.file?.join("/") ?? "");\nexports.serve = (req, res, next) => read(req, res).catch(next);\n`,
    },
  ));

test("a wildcard route with a handler the model can't see becomes a RegExp, keeping req.params", () =>
  migrates(
    { "app.js": app(`app.get("/files/*", require("some-lib").serve());`) },
    { "app.js": app(`app.get(/^\\/files\\/(.*)\\/?$/i, require("some-lib").serve());`) },
  ));

test("a wildcard route whose handler hands req to a function the model can't see becomes a RegExp", () =>
  migrates(
    { "app.js": app(`app.get("/files/*", (req, res) => lib.serve(req, res));`) },
    { "app.js": app(`app.get(/^\\/files\\/(.*)\\/?$/i, (req, res) => lib.serve(req, res));`) },
  ));

test("Express's own middleware on a wildcard route doesn't stop a string path", () =>
  migrates({ "app.js": app(`app.use("/assets/*", express.static("public"));`) }, { "app.js": app(`app.use("/assets/{*splat}", express.static("public"));`) }));

test("routes on a router mounted elsewhere are rewritten", () =>
  migrates(
    { "routes.js": `const router = require("express").Router();\nrouter.get("/:id?", (req, res) => res.end());\nmodule.exports = router;\n` },
    { "routes.js": `const router = require("express").Router();\nrouter.get("{/:id}", (req, res) => res.end());\nmodule.exports = router;\n` },
  ));

test("routes on an app passed in as a parameter are rewritten", () =>
  migrates(
    { "plugin.js": `module.exports = (app) => {\n  app.get("/p/:rev?", (req, res) => res.send(req.params.rev));\n};\n` },
    { "plugin.js": `module.exports = (app) => {\n  app.get("/p{/:rev}", (req, res) => res.send(req.params.rev));\n};\n` },
  ));

test("TypeScript files are migrated", () =>
  migrates(
    { "app.ts": `import express, { Request, Response } from "express";\nconst app = express();\napp.get("/x/:id?", (req: Request, res: Response) => res.end());\n` },
    { "app.ts": `import express, { Request, Response } from "express";\nconst app = express();\napp.get("/x{/:id}", (req: Request, res: Response) => res.end());\n` },
  ));

test("the static pieces of a computed path are rewritten", () =>
  migrates(
    { "app.js": app("const base = '/api';\napp.get(base + '/:id?', (req, res) => res.end());\napp.get(`${base}/files/*`, (req, res) => res.send(req.params[0]));") },
    { "app.js": app("const base = '/api';\napp.get(base + '{/:id}', (req, res) => res.end());\napp.get(`${base}/files/{*splat}`, (req, res) => res.send(req.params.splat?.join(\"/\") ?? \"\"));") },
  ));

test("a computed path whose piece needs a RegExp is left for a person", async () => {
  const left = await leftOn({ "app.js": app("const base = '/api';\napp.get(base + '/:id(\\\\d+)', (req, res) => res.end());") });
  assert.equal(left.length, 1);
  assert.match(left[0], /^app\.js:4: the computed path/);
});
