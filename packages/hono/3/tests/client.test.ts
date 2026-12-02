import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const SERVER = `import { Hono } from "hono";
const app = new Hono().basePath("/api")
  .get("/posts", (c) => c.json([]))
  .post("/posts", (c) => c.json({}, 201))
  .get("/posts/:id", (c) => c.json({}))
  .get("/", (c) => c.text("home"));
export type AppType = typeof app;`;

describe("RPC clients", () => {
  test("a client's app is found through its type, an alias imported from the server file", async () => {
    const out = await inStep(() => {
      const [client] = hono().findClients(parseFile("client.ts").root());
      return [client.nameNode?.text(), client.typeNode?.text(), client.appNode?.getRoot().filename().endsWith("server.ts")];
    }, project({ "server.ts": SERVER, "client.ts": `import { hc } from "hono/client";\nimport type { AppType } from "./server";\nexport const client = hc<AppType>("/");` }));
    assert.deepEqual(out, ["client", "AppType", true]);
  });

  test("a client call's method and path come from its segments; index is the parent path and brackets name params", async () => {
    const out = await inStep(
      () => hono().findClientCalls(parseFile("client.ts").root()).map((c) => [c.method, c.path]),
      project({
        "server.ts": SERVER,
        "client.ts": `import { hc } from "hono/client";\nimport type { AppType } from "./server";
const client = hc<AppType>("/");
await client.api.posts.$get();
await client.api.posts[":id"].$get({ param: { id: "1" } });
await client.api.index.$get();
const url = client.api.posts.$url();`,
      }),
    );
    assert.deepEqual(out, [["GET", "/api/posts"], ["GET", "/api/posts/:id"], ["GET", "/api"], [null, "/api/posts"]]);
  });

  test("routeOf finds the route a client call reaches, by method and path", async () => {
    const out = await inStep(() => {
      const m = hono();
      return m.findClientCalls(parseFile("client.ts").root()).map((c) => m.routeOf(c)?.node.text().split("\n").pop()?.trim() ?? null);
    }, project({
      "server.ts": SERVER,
      "client.ts": `import { hc } from "hono/client";\nimport type { AppType } from "./server";
const client = hc<AppType>("/");
await client.api.posts.$post({ json: {} });
await client.api.missing.$get();`,
    }));
    assert.deepEqual(out, [`.post("/posts", (c) => c.json({}, 201))`, null]);
  });
});
