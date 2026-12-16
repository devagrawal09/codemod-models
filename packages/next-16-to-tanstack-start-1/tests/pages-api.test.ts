// The stand-in pages API routes call (stand-ins/pages-api.ts), run on web Requests as Start's
// server routes get them. Which routes the workflow writes, and where, is pages-api-workflow.test.ts.
import { registerHooks } from "node:module";
import { Readable } from "node:stream";
import { test } from "node:test";
import assert from "node:assert/strict";

// The stand-ins import each other without extensions, as the app's bundler allows.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (specifier.startsWith(".") && !/\.tsx?$/.test(specifier)) return next(`${specifier}.ts`, context);
      throw error;
    }
  },
});
const { pagesApiHandler } = await import("../stand-ins/pages-api.ts");

type Handler = (req: any, res: any) => unknown;
const USERS = ["api", "users", { param: "id", kind: "dynamic" as const }];

function call(handler: Handler, url: string, init: RequestInit = {}, options: { segments?: unknown[]; config?: unknown } = {}) {
  const request = new Request(`http://localhost${url}`, { ...init, ...(init.body ? { duplex: "half" } : {}) } as RequestInit);
  return pagesApiHandler(handler as never, { segments: (options.segments ?? USERS) as never, config: options.config })({ request });
}

const echo: Handler = (req, res) => res.json({ url: req.url, query: req.query, cookies: req.cookies, body: req.body ?? null });

test("req.query has the URL's params, with the route's params over search params of the same name", async () => {
  const response = await call(echo, "/api/users/a%20b?id=x&tag=1&tag=2&q=a%20b");
  assert.deepEqual((await response.json()).query, { tag: ["1", "2"], q: "a b", id: "a b" });
});

test("req.url has the query re-serialized, without the route's params, as Next.js passes it", async () => {
  const response = await call(echo, "/api/users/7?id=x&q=a%20b&flag");
  assert.equal((await response.json()).url, "/api/users/7?q=a+b&flag=");
});

test("catch-all params are arrays of decoded segments, and an optional one is absent without any", async () => {
  const files = [{ param: "path", kind: "catchAll" }];
  const opt = [{ param: "slug", kind: "optionalCatchAll" }];
  assert.deepEqual((await (await call(echo, "/api/f/a/b%2Fc", {}, { segments: ["api", "f", ...files] })).json()).query, { path: ["a", "b/c"] });
  assert.deepEqual((await (await call(echo, "/api/o", {}, { segments: ["api", "o", ...opt] })).json()).query, {});
  assert.equal((await call(echo, "/api/f", {}, { segments: ["api", "f", ...files] })).status, 404);
});

test("req.cookies reads the request's Cookie header, first value of a name winning, not the cookies proxy.ts added", async () => {
  const headers = { cookie: "c=1; c=2; mw=1", "x-next-original-cookie": "c=1; c=2; d=%7B%7D" };
  assert.deepEqual((await (await call(echo, "/api/users/1", { headers })).json()).cookies, { c: "1", d: "{}" });
});

test("the body parser reads JSON, forms and text, as Next.js does", async () => {
  const cases: [string, string, unknown][] = [
    ["application/json", '{"n":1}', { n: 1 }],
    ["application/json", "", {}],
    ['application/json; charset="utf-8"', '{"n":1}', { n: 1 }],
    ["application/x-www-form-urlencoded", "a=1&a=2&b=%20", { a: ["1", "2"], b: " " }],
    ["text/plain", "hello", "hello"],
    ["application/json; charset", '{"n":1}', '{"n":1}'],
  ];
  for (const [type, body, expected] of cases) {
    const response = await call(echo, "/api/users/1", { method: "POST", headers: { "content-type": type }, body });
    assert.deepEqual((await response.json()).body, expected, `${type}: ${body}`);
  }
});

test("a body the parser refuses is a 400 or a 413 with Next.js's message", async () => {
  const invalid = await call(echo, "/api/users/1", { method: "POST", headers: { "content-type": "application/json" }, body: "{" });
  assert.deepEqual([invalid.status, await invalid.text()], [400, "Invalid JSON"]);
  const small = await call(echo, "/api/users/1", { method: "POST", body: "0123456789a" }, { config: { api: { bodyParser: { sizeLimit: "10b" } } } });
  assert.deepEqual([small.status, await small.text()], [413, "Body exceeded 10b limit"]);
});

test("bodyParser: false leaves the body to the handler to read", async () => {
  const handler: Handler = async (req, res) => {
    let bytes = 0;
    for await (const chunk of req) bytes += chunk.length;
    res.json({ body: req.body ?? null, bytes });
  };
  const response = await call(handler, "/api/users/1", { method: "POST", body: '{"n":1}', headers: { "content-type": "application/json" } }, { config: { api: { bodyParser: false } } });
  assert.deepEqual(await response.json(), { body: null, bytes: 7 });
});

test("res.redirect sends Location and the URL as the body, 307 by default", async () => {
  const response = await call((_req, res) => res.redirect("/next"), "/api/users/1");
  assert.deepEqual([response.status, response.headers.get("location"), await response.text()], [307, "/next", "/next"]);
});

// The ETags are what Next.js 16's generateETag gives for the same payloads (a Buffer's is its JSON's).
test("res.send sends JSON-like values as JSON and Buffers and streams as octets, with Next.js's ETags", async () => {
  const sent = async (body: unknown) => {
    const response = await call((_req, res) => res.send(body), "/api/users/1");
    return [response.headers.get("content-type"), response.headers.get("etag"), await response.text()];
  };
  assert.deepEqual(await sent({ hello: "world" }), ["application/json; charset=utf-8", '"kxl31zjxesh"', '{"hello":"world"}']);
  assert.deepEqual(await sent(Buffer.from("bytes")), ["application/octet-stream", '"15yh940j8x419"', "bytes"]);
  assert.deepEqual(await sent(Readable.from(["piped ", "stream"])), ["application/octet-stream", null, "piped stream"]);
});

test("a request whose If-None-Match has the ETag gets a 304", async () => {
  const response = await call((_req, res) => res.send({ hello: "world" }), "/api/users/1", { headers: { "if-none-match": '"kxl31zjxesh"' } });
  assert.deepEqual([response.status, await response.text()], [304, ""]);
});

test("a HEAD request keeps the handler's status and headers, without a body", async () => {
  const response = await call((_req, res) => res.status(201).json({ ok: true }), "/api/users/1", { method: "HEAD" });
  assert.deepEqual([response.status, response.headers.get("content-length"), response.body], [201, "11", null]);
});

test("a handler that throws answers 500, and preview-only res methods throw", async () => {
  for (const handler of [() => { throw new Error("boom"); }, async (_req: unknown, res: any) => res.revalidate("/")] as Handler[]) {
    const original = console.error;
    console.error = () => {};
    const response = await call(handler, "/api/users/1").finally(() => (console.error = original));
    assert.deepEqual([response.status, await response.text()], [500, "Internal Server Error"]);
  }
});

test("a body written over time streams: the response arrives before the handler ends", async () => {
  let release!: () => void;
  const finished = new Promise<void>((resolve) => (release = resolve));
  const handler: Handler = async (_req, res) => {
    res.write("first");
    await finished;
    res.end("last");
  };
  const response = await call(handler, "/api/users/1");
  const reader = response.body!.getReader();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "first");
  release();
  assert.equal(new TextDecoder().decode((await reader.read()).value), "last");
});

test("a client that goes away closes the handler's response", async () => {
  let closed!: () => void;
  const gone = new Promise<void>((resolve) => (closed = resolve));
  const handler: Handler = (_req, res) => {
    res.on("close", closed);
    res.write("first");
  };
  const response = await call(handler, "/api/users/1");
  await response.body!.cancel();
  await gone;
});
