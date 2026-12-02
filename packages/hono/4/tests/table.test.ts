import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const USERS = `import { Hono } from "hono";
const users = new Hono().basePath("/users");
users.get("/", (c) => c.json([]));
users.get("/:id", (c) => c.json({}));
export default users;`;

describe("route table", () => {
  test("an app's table merges its base path, its mounts and each sub-app's base path, across files, in the order they run", async () => {
    const out = await inStep(() => {
      const m = hono();
      return m.routeTable(m.findApps(parseFile("app.ts").root())[0]).map((e) => `${e.kind} ${e.methods} ${e.paths}`);
    }, project({
      "users.ts": USERS,
      "app.ts": `import { Hono } from "hono";\nimport users from "./users";
const app = new Hono().basePath("/api");
app.use(logger());
app.get("/health", (c) => c.text("ok"));
app.route("/v1", users);`,
    }));
    assert.deepEqual(out, ["middleware ALL /api/*", "route GET /api/health", "route GET /api/v1/users", "route GET /api/v1/users/:id"]);
  });

  test("routes added to a sub-app after it is mounted are not served, as in Hono", async () => {
    const out = await inStep(() => {
      const m = hono();
      return m.routeTable(m.appOf(parseFile("app.ts").root().find("app.route($$$)")!.field("function")!.field("object"))!).map((e) => e.paths?.[0]);
    }, project({
      "app.ts": `import { Hono } from "hono";
const sub = new Hono();
sub.get("/before", (c) => c.text("x"));
const app = new Hono();
app.route("/sub", sub);
sub.get("/after", (c) => c.text("x"));`,
    }));
    assert.deepEqual(out, ["/sub/before"]);
  });

  test("each entry names the route() calls that bring it in, outermost first", async () => {
    const out = await inStep(() => {
      const m = hono();
      const [entry] = m.routeTable(m.findApps(parseFile("app.ts").root())[0]);
      return entry.mountNodes.map((n) => n.text());
    }, project({
      "leaf.ts": `import { Hono } from "hono";\nexport const leaf = new Hono().get("/x", (c) => c.text("x"));`,
      "mid.ts": `import { Hono } from "hono";\nimport { leaf } from "./leaf";\nexport const mid = new Hono().route("/leaf", leaf);`,
      "app.ts": `import { Hono } from "hono";\nimport { mid } from "./mid";\nconst app = new Hono().route("/mid", mid);`,
    }));
    assert.deepEqual(out, [`new Hono().route("/mid", mid)`, `new Hono().route("/leaf", leaf)`]);
  });

  test("mountsLookup lets crawl() reach every app mounted below one", async () => {
    const out = await inStep(async () => {
      const { crawl } = await import("codemod/ast-grep");
      const m = hono();
      const [app] = m.findApps(parseFile("app.ts").root());
      const reached = await crawl(m.mountsLookup([app]), app.node);
      return [...reached.keys()].map((n) => n.getRoot().filename().split("/").pop()).sort();
    }, project({
      "leaf.ts": `import { Hono } from "hono";\nexport const leaf = new Hono();`,
      "mid.ts": `import { Hono } from "hono";\nimport { leaf } from "./leaf";\nexport const mid = new Hono().route("/leaf", leaf);`,
      "app.ts": `import { Hono } from "hono";\nimport { mid } from "./mid";\nconst app = new Hono().route("/mid", mid);`,
    }));
    assert.deepEqual(out, ["app.ts", "leaf.ts", "mid.ts"]);
  });
});
