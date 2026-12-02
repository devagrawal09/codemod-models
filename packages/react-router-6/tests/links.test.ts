import assert from "node:assert/strict";
import { test } from "node:test";
import { dataRouter, declarative } from "./fixtures.ts";
import { query } from "./helpers.ts";

test("a relative link resolves against the route it is rendered in", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `const l = rr.findLinks(root)[0]; return [l.to, l.relative, rr.routeById(root, l.routeId).fullPath];`), ["teams/7", true, "/teams/:teamId"]);
});

test("links are recognized through aliases and namespace imports, and a local Link is not React Router's", async () => {
  assert.deepEqual(await query(declarative, "src/app.tsx", `return rr.findLinks(root).map((l) => l.to);`), ["teams/7", "/about"]);
});

test("navigate() from useNavigate() is a link", async () => {
  assert.deepEqual(await query(dataRouter, "src/main.tsx", `return rr.findLinks(root).filter((l) => l.via === "navigate").map((l) => l.routeId);`), ["src/main.tsx:0-0"]);
});

