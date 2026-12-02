import assert from "node:assert/strict";
import { describe, test } from "node:test";
import { inStep, project } from "./harness.ts";

const HEAD = `import { Hono } from "hono";\nconst app = new Hono();\n`;

describe("handlers", () => {
  test("each registered function is a handler of its kind, with its context and next parameters", async () => {
    const out = await inStep(
      () => hono().findHandlers(parseFile("app.ts").root()).map((h) => [h.kind, h.contextNode?.text() ?? null, h.nextNode?.text() ?? null]),
      project({
        "app.ts": `${HEAD}app.use(async (ctx, next) => { await next(); });
app.get("/x", async (c, next) => next(), (c) => c.text("x"));
app.onError((err, c) => c.text("bad", 500));
app.notFound((c) => c.text("none", 404));`,
      }),
    );
    assert.deepEqual(out, [
      ["middleware", "ctx", "next"],
      ["middleware", "c", "next"],
      ["handler", "c", null],
      ["onError", "c", null],
      ["notFound", "c", null],
    ]);
  });

  test("a middleware factory's call is a handler with no function", async () => {
    const out = await inStep(
      () => hono().findHandlers(parseFile("app.ts").root()).map((h) => [h.node.text(), h.functionNode]),
      project({ "app.ts": `${HEAD}import { cors } from "hono/cors";\napp.use(cors());` }),
    );
    assert.deepEqual(out, [["cors()", null]]);
  });

  test("a function declared in one file and registered by name in another is a handler in its own file", async () => {
    const out = await inStep(
      () => hono().findHandlers(parseFile("handlers.ts").root()).map((h) => [h.kind, h.siteNode?.getRoot().filename().split("/").pop()]),
      project({
        "handlers.ts": `import type { Context } from "hono";\nexport const getUser = (c) => c.json({});`,
        "app.ts": `${HEAD}import { getUser } from "./handlers";\napp.get("/user", getUser);`,
      }),
    );
    assert.deepEqual(out, [["handler", "app.ts"]]);
  });

  test("createMiddleware and a factory's createHandlers make handlers", async () => {
    const out = await inStep(
      () => hono().findHandlers(parseFile("app.ts").root()).map((h) => h.kind),
      project({
        "app.ts": `import { createFactory, createMiddleware } from "hono/factory";
export const auth = createMiddleware(async (c, next) => { await next(); });
const factory = createFactory();
export const handlers = factory.createHandlers(async (c, next) => next(), (c) => c.json({}));`,
      }),
    );
    assert.deepEqual(out, ["middleware", "middleware", "handler"]);
  });

  test("a function with a parameter typed Context is a typed handler", async () => {
    const out = await inStep(
      () => hono().findHandlers(parseFile("a.ts").root()).map((h) => [h.kind, h.contextNode?.text()]),
      project({ "a.ts": `import type { Context } from "hono";\nexport function deny(ctx: Context<Env>, reason: string) { return ctx.json({ reason }, 403); }` }),
    );
    assert.deepEqual(out, [["typed", "ctx"]]);
  });

  test("contextOf gives the innermost handler around a node", async () => {
    const out = await inStep(() => {
      const root = parseFile("app.ts").root();
      const h = hono().contextOf(root.find(`c.json($$$)`)!);
      return [h?.kind, h?.siteNode?.text().slice(0, 12)];
    }, project({ "app.ts": `${HEAD}app.get("/x", (c) => { const f = () => c.json({}); return f(); });` }));
    assert.deepEqual(out, ["handler", `app.get("/x"`]);
  });
});

describe("context", () => {
  test("a use reads two members under req, var and env, one otherwise, and the bare context when passed on", async () => {
    const out = await inStep(
      () => hono().findContextUses(parseFile("app.ts").root()).map((u) => [u.member, u.called]),
      project({
        "app.ts": `${HEAD}import { getCookie } from "hono/cookie";
app.get("/x", async (c) => {
  const id = c.req.param("id");
  const user = c.var.user.name;
  const db = c.env["DB"];
  c.header("x-id", id);
  getCookie(c, "s");
  return c.json({ id, user });
});`,
      }),
    );
    assert.deepEqual(out, [["req.param", true], ["var.user", false], ["env.DB", false], ["header", true], ["", false], ["json", true]]);
  });

  test("Hono 3's cookie, runtime and raw request members are uses like any other", async () => {
    const out = await inStep(
      () => hono().findContextUses(parseFile("app.ts").root()).map((u) => [u.member, u.called]),
      project({
        "app.ts": `${HEAD}app.get("/x", (c) => {
  const s = c.req.cookie("s");
  const auth = c.req.headers.get("authorization");
  c.cookie("seen", "1", { path: "/" });
  return c.text(c.runtime);
});`,
      }),
    );
    assert.deepEqual(out, [["req.cookie", true], ["req.headers", false], ["cookie", true], ["text", true], ["runtime", false]]);
  });

  test("responses give their kind and status: notFound is 404, a redirect with none is 302, a streaming helper is a response", async () => {
    const out = await inStep(
      () => hono().findResponses(parseFile("app.ts").root()).map((r) => [r.kind, r.status]),
      project({
        "app.ts": `${HEAD}import { streamText } from "hono/streaming";
const CREATED = 201;
app.get("/a", (c) => c.json({}, CREATED));
app.get("/b", (c) => c.redirect("/a"));
app.get("/c", (c) => c.notFound());
app.get("/d", (c) => c.text("x", status));
app.get("/e", (c) => streamText(c, async (s) => s.write("x")));`,
      }),
    );
    assert.deepEqual(out, [["json", 201], ["redirect", 302], ["notFound", 404], ["text", null], ["streamText", null]]);
  });

  test("c.jsonT(), c.stream() and c.streamText() are responses, with the status they are given", async () => {
    const out = await inStep(
      () => hono().findResponses(parseFile("app.ts").root()).map((r) => [r.kind, r.status, r.bodyNode?.text().slice(0, 5) ?? null]),
      project({
        "app.ts": `${HEAD}app.get("/a", (c) => c.jsonT({ ok: true }, 201));
app.get("/b", (c) => c.stream(async (s) => s.write("x")));
app.get("/c", (c) => c.streamText(async (s) => s.write("x"), 202, { "x-a": "1" }));`,
      }),
    );
    assert.deepEqual(out, [["jsonT", 201, "{ ok:"], ["stream", null, "async"], ["streamText", 202, "async"]]);
  });

  test("validator() gives its target and function", async () => {
    const out = await inStep(
      () => hono().findValidators(parseFile("app.ts").root()).map((v) => [v.target, !!v.functionNode]),
      project({ "app.ts": `${HEAD}import { validator } from "hono/validator";\napp.post("/x", validator("json", (value, c) => value), (c) => c.json(c.req.valid("json")));` }),
    );
    assert.deepEqual(out, [["json", true]]);
  });

  test("new HTTPException gives its status and message", async () => {
    const out = await inStep(
      () => hono().findHttpExceptions(parseFile("app.ts").root()).map((e) => [e.status, e.messageNode?.text()]),
      project({ "app.ts": `import { HTTPException } from "hono/http-exception";\nthrow new HTTPException(401, { message: "nope" });` }),
    );
    assert.deepEqual(out, [[401, `"nope"`]]);
  });
});
