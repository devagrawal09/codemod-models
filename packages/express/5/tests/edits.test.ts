import assert from "node:assert/strict";
import { test } from "node:test";
import { changesOf, project } from "./harness.ts";


test("setPath replaces a route's path in the file's quote style", async () => {
  const out = await changesOf(() => commitChanges(express().setPath(express().findRoutes(parseFile("a.js").root())[0], "/v2/users")), project({ "a.js": `const app = require("express")();\napp.get('/users', list);` }));
  assert.equal(out["a.js"], `const app = require("express")();\napp.get('/v2/users', list);`);
});

test("removeRoute removes a route's statement, or its link in a chain", async () => {
  const out = await changesOf(() => {
    const { findRoutes, removeRoute } = express();
    commitChanges(findRoutes(parseFile("a.js").root()).filter((r) => r.method === "DELETE").flatMap(removeRoute));
  }, project({ "a.js": `const app = require("express")();\napp.delete("/a", a);\napp.route("/b").get(b).delete(c);\napp.get("/c", c);` }));
  assert.equal(out["a.js"], `const app = require("express")();\napp.route("/b").get(b);\napp.get("/c", c);`);
});

test("addRoute adds after the app's last registration", async () => {
  const out = await changesOf(() => {
    const { findApps, addRoute } = express();
    commitChanges(addRoute(findApps(parseFile("a.js").root())[0], "post", "/b", "create"));
  }, project({ "a.js": `const express = require("express");\nconst app = express();\napp.get("/a", a);\napp.listen(3000);` }));
  assert.equal(out["a.js"], `const express = require("express");\nconst app = express();\napp.get("/a", a);\napp.post("/b", create);\napp.listen(3000);`);
});

test("addMount requires the router in a CommonJS file, reusing an existing require", async () => {
  const out = await changesOf(() => {
    const { findApps, addMount } = express();
    commitChanges(addMount(findApps(parseFile("a.js").root())[0], "/users", "./users", "users"));
  }, project({ "a.js": `const express = require("express");\nconst app = express();\napp.get("/a", a);`, "users.js": `module.exports = require("express").Router();` }));
  assert.equal(out["a.js"], `const express = require("express");\nconst users = require("./users");\nconst app = express();\napp.get("/a", a);\napp.use("/users", users);`);
});

test("addMount imports the router in an ES module", async () => {
  const out = await changesOf(() => {
    const { findApps, addMount } = express();
    commitChanges(addMount(findApps(parseFile("a.mjs").root())[0], "/users", "./users.mjs", "users"));
  }, project({ "a.mjs": `import express from "express";\nconst app = express();\napp.get("/a", a);`, "users.mjs": `import { Router } from "express";\nexport default Router();` }));
  assert.equal(out["a.mjs"], `import express from "express";\nimport users from "./users.mjs";\nconst app = express();\napp.get("/a", a);\napp.use("/users", users);`);
});

test("setPath throws on a path Express 5 can't parse, naming it", async () => {
  await assert.rejects(
    changesOf(() => express().setPath(express().findRoutes(parseFile("a.js").root())[0], "/users/:id?"), project({ "a.js": `const app = require("express")();\napp.get("/users", list);` })),
    /"\/users\/:id\?" is not an Express 5 path: unexpected \? at 10/,
  );
});

test("addRoute throws on a method Express 5 doesn't route", async () => {
  await assert.rejects(
    changesOf(() => express().addRoute(express().findApps(parseFile("a.js").root())[0], "fetch", "/", "h"), project({ "a.js": `const app = require("express")();` })),
    /Express 5 has no `fetch` route method/,
  );
});
