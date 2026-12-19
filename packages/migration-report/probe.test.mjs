import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { compare } from "./probe.mjs";

async function listen(t, reply) {
  const seen = [];
  const server = createServer((req, res) => {
    seen.push({ url: req.url, host: req.headers.host, acceptEncoding: req.headers["accept-encoding"] });
    reply(req, res);
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise(done => { server.closeAllConnections(); server.close(done); }));
  return { seen, origin: "http://localhost:" + server.address().port };
}
function text(res, body, contentType = "text/plain", status = 200) {
  res.writeHead(status, { "content-type": contentType });
  res.end(body);
}
const report = (...samples) => ({ routes: [{ route: "/:item", samples, locations: ["routes/layout.tsx:1"] }] });
const hash = data => createHash("sha256").update(data).digest("hex");

test("uses reported samples once in deterministic order and hashes every raw hop", async t => {
  const start = await listen(t, (req, res) => {
    if (req.url === "/jump?x=1") {
      res.writeHead(307, { location: "http://" + req.headers.host + "/page?q=%2F" });
      res.end("redirect bytes");
    } else if (req.url === "/page?q=%2F") {
      text(res, "<html><!-- <title>not a title</title> --><script>const tag = '<title>also not a title</title>';</script><TITLE data-inert=\"a > b\"> Demo &amp; docs </TITLE><p>ok</p>", "text/html; charset=UTF-8");
    } else {
      text(res, "raw\r\n", "text/markdown; charset=utf-8", 404);
    }
  });
  const end = await listen(t, (req, res) => {
    if (req.url === "/jump?x=1") {
      res.writeHead(307, { location: "http://" + req.headers.host + "/page?q=%2F" });
      res.end("redirect bytes");
    } else if (req.url === "/page?q=%2F") {
      text(res, "<html><!-- <title>not a title</title> --><script>const tag = '<title>also not a title</title>';</script><TITLE data-inert=\"a > b\"> Demo &amp; docs </TITLE><p>ok</p>", "text/html; charset=UTF-8");
    } else {
      text(res, "raw\r\n", "text/markdown; charset=utf-8", 404);
    }
  });
  const input = report("/missing", "/jump?x=1", "/missing");
  input.routes.push({ route: "/other", samples: ["/jump?x=1"] }, { route: "/unproven/:id", samples: [] });
  const result = await compare(input, start.origin, end.origin);
  assert.deepEqual(start.seen.map(x => x.url), ["/jump?x=1", "/page?q=%2F", "/missing"]);
  assert.deepEqual(end.seen.map(x => x.url), start.seen.map(x => x.url));
  assert.ok(start.seen.every(x => x.host === new URL(start.origin).host && x.acceptEncoding === "identity"));
  assert.deepEqual(result.summary, { routes: 3, samples: 2, httpMatches: 2, bodyMatches: 2, exactMatches: 2, errors: 0, limited: 0 });
  assert.deepEqual(result.unsampled, ["/unproven/:id"]);
  const [jump, absent] = result.rows;
  assert.deepEqual(jump.routes, ["/:item", "/other"]);
  assert.equal(jump.stock.hops[0].bodySha256, hash("redirect bytes"));
  assert.equal(jump.stock.hops[0].location, start.origin + "/page?q=%2F");
  assert.equal(jump.migrated.hops[0].location, end.origin + "/page?q=%2F");
  assert.equal(jump.stock.hops[1].title, " Demo &amp; docs ");
  assert.equal(jump.stock.hops[1].contentType, "text/html; charset=UTF-8");
  assert.equal(absent.stock.hops[0].status, 404);
  assert.equal(absent.stock.hops[0].bodySha256, hash("raw\r\n"));
});

test("does not follow external, credentialed or other-port redirects; flags invalid samples before any request", async t => {
  const foreign = await listen(t, (_req, res) => text(res, "must not be hit"));
  const local = await listen(t, (req, res) => {
    const location = req.url === "/different-port" ? foreign.origin + "/" :
      req.url === "/remote" ? "http://example.invalid" : "//marker@localhost:4242";
    res.writeHead(302, { location });
    res.end();
  });
  for (const bad of ["//example.invalid/", "/\\example.invalid", "http://example.invalid/", "not-relative", "/hi\nthere"]) {
    await assert.rejects(compare(report("/safe", bad), local.origin, local.origin), /Unsafe sample/);
  }
  await assert.rejects(compare(report("/safe"), "http://localhost.example.invalid", local.origin), /loopback origin/);
  await assert.rejects(compare(report("/safe"), "http://user@localhost", local.origin), /loopback origin/);
  assert.equal(local.seen.length, 0);
  const result = await compare(report("/different-port", "/remote", "/credentialed"), local.origin, local.origin);
  assert.equal(foreign.seen.length, 0);
  assert.ok(result.rows.every(x => x.stock.stop === "off-origin" && x.stock.hops.length === 1));
});

test("keeps empty Location and exact case, isolates nonmatching bodies, and reports time/size/hop limits", async t => {
  const one = await listen(t, (req, res) => {
    if (req.url === "/empty") { res.writeHead(307, { location: "" }); res.end(); }
    else if (req.url === "/slow") return;
    else if (req.url === "/many") { res.writeHead(307, { location: "/other" }); res.end(); }
    else if (req.url === "/long") text(res, "1234567890");
    else if (req.url === "/case") text(res, "same", "text/html; charset=UTF-8");
    else text(res, "one");
  });
  const two = await listen(t, (req, res) => {
    if (req.url === "/empty") { res.writeHead(307, { location: "/" }); res.end(); }
    else if (req.url === "/slow") return;
    else if (req.url === "/many") { res.writeHead(307, { location: "/other" }); res.end(); }
    else if (req.url === "/long") text(res, "1234567890");
    else if (req.url === "/case") text(res, "same", "text/html; charset=utf-8");
    else text(res, "two");
  });
  const results = await compare(report("/empty", "/case", "/body"), one.origin, two.origin);
  assert.equal(results.summary.errors, 0);
  assert.equal(results.summary.exactMatches, 0);
  const byPath = Object.fromEntries(results.rows.map(x => [x.sample,x]));
  assert.deepEqual(byPath["/body"].matches, { http: true, body: false, exact: false });
  assert.deepEqual(byPath["/case"].matches, { http: false, body: true, exact: false });
  assert.equal(byPath["/empty"].stock.hops[0].location, "");
  assert.equal(byPath["/empty"].stock.stop, "redirect-loop");

  const limits = await compare(report("/slow", "/many", "/long"), one.origin, two.origin, { timeoutMs: 150, maxBytes: 5, maxHops: 0 });
  assert.equal(limits.summary.errors, 2);
  assert.equal(limits.summary.limited, 1);
  assert.equal(limits.summary.exactMatches, 0);
  assert.match(limits.rows.find(x => x.sample === "/long").stock.error.message, /exceeds 5 bytes/);
  assert.equal(limits.rows.find(x => x.sample === "/slow").stock.error.code, "ABORT_ERR");
  assert.equal(limits.rows.find(x => x.sample === "/many").stock.stop, "hop-limit");
});
