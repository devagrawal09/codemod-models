import assert from "node:assert/strict";
import { test } from "node:test";
import { inStep, project } from "./harness.ts";

const tableOf = () => {
  const { findApps, routeTable } = express();
  const [app] = findApps(parseFile("app.js").root()).filter((a) => a.kind === "app");
  return routeTable(app).map((e) => `${e.kind === "route" ? e.methods.join() : "USE"} ${e.paths?.join(",") ?? "?"}`);
};

test("the route table follows routers mounted from other files and joins their paths, in registration order", async () => {
  const out = await inStep(tableOf, project({
    "app.js": `const express = require("express");\nconst app = express();\napp.use(express.json());\napp.use("/api", require("./routes"));\napp.get("/health", ok);`,
    "routes/index.js": `const router = require("express").Router();\nrouter.use("/users", require("./users"));\nrouter.get("/", list);\nmodule.exports = router;`,
    "routes/users.js": `const router = require("express").Router();\nrouter.get("/:id", show);\nrouter.route("/").post(create);\nmodule.exports = router;`,
  }));
  assert.deepEqual(out, ["USE /", "GET /api/users/:id", "POST /api/users", "GET /api", "GET /health"]);
});

test("a router mounted twice appears under both paths, and a non-static mount path makes its entries' paths unknown", async () => {
  const out = await inStep(tableOf, project({
    "app.js": `const express = require("express");\nconst app = express();\nconst v = require("./v");\napp.use("/v1", v);\napp.use("/latest", v);\napp.use(base, require("./w"));`,
    "v.js": `const r = require("express").Router();\nr.get("/x", x);\nmodule.exports = r;`,
    "w.js": `const r = require("express").Router();\nr.get("/y", y);\nmodule.exports = r;`,
  }));
  assert.deepEqual(out, ["GET /v1/x", "GET /latest/x", "GET ?"]);
});
