import assert from "node:assert/strict";
import { test } from "node:test";
import { runOn } from "./harness.ts";

const route = `const express = require("express");\nconst app = express();\napp.get("/a/:id?", (req, res) => res.end());\n`;

test("express is bumped to ^5.1.0", async () => {
  const run = await runOn({ "app.js": route });
  assert.deepEqual(JSON.parse(run.files["package.json"]).dependencies, { express: "^5.1.0" });
});
test("@types/express is bumped to ^5.0.0 where declared", async () => {
  const run = await runOn({ "package.json": JSON.stringify({ dependencies: { express: "^4.21.2" }, devDependencies: { "@types/express": "^4.17.21" } }), "app.js": route });
  assert.deepEqual(JSON.parse(run.files["package.json"]).devDependencies, { "@types/express": "^5.0.0" });
});
test("a project on Express 5 is left as it is", async () => {
  const run = await runOn({ "package.json": JSON.stringify({ dependencies: { express: "^5.1.0" } }), "app.js": route });
  assert.deepEqual(run.changes, {});
});
test("in a workspace, only packages on Express 4 are migrated", async () => {
  const run = await runOn({
    "package.json": JSON.stringify({ private: true, workspaces: ["apps/*"] }),
    "apps/old/package.json": JSON.stringify({ name: "old", dependencies: { express: "^4.21.2" } }),
    "apps/old/app.js": route,
    "apps/new/package.json": JSON.stringify({ name: "new", dependencies: { express: "^5.1.0" } }),
    "apps/new/app.js": route,
  });
  assert.deepEqual(Object.keys(run.changes).sort(), ["apps/old/app.js", "apps/old/package.json"]);
});
