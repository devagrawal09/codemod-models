import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { errorOf, inStep, project } from "./harness.ts";

describe("apps and routers", () => {
  test("express() is an app and express.Router() a router, each with its name", async () => {
    const out = await inStep(
      () => express().findApps(parseFile("app.js").root()).map((a) => [a.kind, a.nameNode?.text()]),
      project({ "app.js": `const express = require("express");\nconst app = express();\nconst api = express.Router({ mergeParams: true });` }),
    );
    assert.deepEqual(out, [["app", "app"], ["router", "api"]]);
  });

  test("Express is recognized through require, destructuring, default, namespace and named imports", async () => {
    const out = await inStep(
      () => ["a.js", "b.js", "c.ts", "d.ts", "e.ts", "f.js"].map((f) => express().findApps(parseFile(f).root()).map((a) => a.kind).join()),
      project({
        "a.js": `const e = require("express");\nconst app = e();`,
        "b.js": `const { Router } = require("express");\nconst r = Router();\nconst s = require("express").Router();`,
        "c.ts": `import express from "express";\nconst app = express();`,
        "d.ts": `import * as express from "express";\nconst app = express();`,
        "e.ts": `import { Router as R } from "express";\nconst r = R();`,
        "f.js": `const app = require("express")();`,
      }),
    );
    assert.deepEqual(out, ["app", "router,router", "app", "app", "router", "app"]);
  });

  test("an app assigned to module.exports and a name at once has that name, and routes on the name are its", async () => {
    const out = await inStep(() => {
      const root = parseFile("a.js").root();
      const [app] = express().findApps(root);
      return [app.nameNode?.text(), app.exportName, express().findRoutes(root).map((r) => r.appNode?.key() === app.node.key())];
    }, project({ "a.js": `const express = require("express");\nvar app = module.exports = express();\napp.get("/", (req, res) => res.end());` }));
    assert.deepEqual(out, ["app", "default", [true]]);
  });

  test("a local function named express or Router is not Express's", async () => {
    const out = await inStep(
      () => express().findApps(parseFile("a.js").root()).length,
      project({ "a.js": `function express() { return {}; }\nconst Router = () => ({});\nconst app = express();\nconst r = Router();` }),
    );
    assert.equal(out, 0);
  });

  test("an app's export name is read from module.exports, exports.x, export default and named exports", async () => {
    const out = await inStep(
      () => ["a.js", "b.js", "c.js", "d.ts", "e.ts"].map((f) => express().findApps(parseFile(f).root())[0].exportName),
      project({
        "a.js": `const express = require("express");\nconst router = express.Router();\nmodule.exports = router;`,
        "b.js": `const express = require("express");\nexports.api = express.Router();`,
        "c.js": `const express = require("express");\nconst app = express();\nmodule.exports = { app };`,
        "d.ts": `import express from "express";\nexport default express();`,
        "e.ts": `import { Router } from "express";\nexport const users = Router();`,
      }),
    );
    assert.deepEqual(out, ["default", "api", "app", "default", "users"]);
  });

  test("appOf follows a require() of another file to the router it exports", async () => {
    const out = await inStep(() => {
      const root = parseFile("app.js").root();
      const arg = root.find("app.use($P, $R)")!.getMatch("R")!;
      const sub = express().appOf(arg);
      return [sub?.kind, sub?.node.getRoot().filename().endsWith("routes/users.js")];
    }, project({
      "app.js": `const express = require("express");\nconst app = express();\nconst users = require("./routes/users");\napp.use("/users", users);`,
      "routes/users.js": `const router = require("express").Router();\nmodule.exports = router;`,
    }));
    assert.deepEqual(out, ["router", true]);
  });

  test("an app returned by a function another module exports is an app", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("admin.js").root()).map((r) => r.paths), project({
      "admin.js": `const util = require("./util");\nconst admin = util.createApp();\nadmin.get("/flows", list);`,
      "util.js": `const express = require("express");\nmodule.exports = {\n  createApp: function () {\n    const app = express();\n    return app;\n  },\n};`,
    }));
    assert.deepEqual(out, [["/flows"]]);
  });

  test("a project's own modules kept under node_modules are followed too", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("packages/node_modules/api/admin.js").root()).map((r) => r.paths), project({
      "packages/node_modules/api/admin.js": `const util = require("./util");\nconst admin = util.createApp();\nadmin.get("/flows", list);`,
      "packages/node_modules/api/util.js": `const express = require("express");\nmodule.exports = { createApp() { return express(); } };`,
    }));
    assert.deepEqual(out, [["/flows"]]);
  });

  test("a variable declared empty and assigned express() later is an app", async () => {
    const out = await inStep(() => express().findRoutes(parseFile("app.js").root()).map((r) => r.paths), project({
      "app.js": `const express = require("express");\nlet app;\nbefore(() => { app = express(); app.get("/a", other.handler); });\nbefore(() => { app = express(); app.get("/b", other.handler); });`,
    }));
    assert.deepEqual(out, [["/a"], ["/b"]]);
  });

  test("appOf follows an ES import of a default-exported router", async () => {
    const out = await inStep(() => {
      const root = parseFile("app.ts").root();
      return express().appOf(root.find("app.use($P, $R)")!.getMatch("R")!)?.kind;
    }, project({
      "app.ts": `import express from "express";\nimport users from "./users";\nconst app = express();\napp.use("/users", users);`,
      "users.ts": `import { Router } from "express";\nconst r = Router();\nexport default r;`,
    }));
    assert.equal(out, "router");
  });

  test("a call of a function that returns an app is that app", async () => {
    const out = await inStep(() => {
      const root = parseFile("a.js").root();
      return express().appOf(root.find("server.listen($P)")!.field("function")!.field("object"))?.nameNode?.text();
    }, project({ "a.js": `const express = require("express");\nfunction create() { const app = express(); return app; }\nconst server = create();\nserver.listen(3000);` }));
    assert.equal(out, "app");
  });
});

describe("version check", () => {
  test("a file whose package.json declares Express 4 throws, naming the range and the option", async () => {
    const error = await errorOf(() => express().findApps(parseFile("a.js").root()), project({ "a.js": `const express = require("express");` }, "^4.21.0"));
    assert.match(error, /a\.js: this model reads Express 5, but package\.json declares express \^4\.21\.0; pass express\(\{ checkVersion: false \}\)/);
  });

  test("checkVersion: false reads a file on another major", async () => {
    const out = await inStep(() => express({ checkVersion: false }).findApps(parseFile("a.js").root()).length, project({ "a.js": `const app = require("express")();` }, "^4.21.0"));
    assert.equal(out, 1);
  });

  test("an unknown option throws", async () => {
    const error = await errorOf(() => express({ strict: true } as never), project({}));
    assert.match(error, /express\(\): unknown option `strict`/);
  });
});
