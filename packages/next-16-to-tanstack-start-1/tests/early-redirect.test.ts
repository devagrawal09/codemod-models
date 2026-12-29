import assert from "node:assert/strict";
import { test } from "node:test";
import { runNextPipeline } from "../stand-ins/next/request.ts";

export const earlyRedirectConfig = {
  basePath: "/library",
  async headers() {
    return [
      { source: "/folio", headers: [{ key: "x-collection", value: "folio" }] },
      {
        source: "/folio",
        has: [{ type: "header" as const, key: "x-canary-label", value: "green" }],
        headers: [{ key: "x-label-match", value: "green-only" }],
      },
      { source: "/different", headers: [{ key: "x-other-collection", value: "must-not-leak" }] },
    ];
  },
};

const cases = [
  ["/library/folio/?edition=2", "green", "/library/folio?edition=2", "folio", "green-only"],
  // A spelling redirect runs before the canonical destination's rules. In
  // tools/canonical-headers.mjs real Next matches the incoming spelling only.
  ["/library/%66olio/?edition=2", "green", "/library/folio?edition=2", null, null],
  ["/library/%66olio/?edition=2", "purple", "/library/folio?edition=2", null, null],
  ["/library/%6dissing/?edition=2", "green", "/library/missing?edition=2", null, null],
] as const;

for (const [path, label, location, collection, labelMatch] of cases) {
  test(`early redirect at ${path} with ${label}: only applicable configured headers`, async () => {
    const response = await runNextPipeline(
      new Request(new URL(path, "https://example.test"), { headers: { "x-canary-label": label } }),
      { config: earlyRedirectConfig, proxy: () => assert.fail("redirect must precede proxy") },
      () => assert.fail("redirect must precede the route handler"),
    );
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), location);
    assert.equal(response.headers.get("x-collection"), collection);
    assert.equal(response.headers.get("x-label-match"), labelMatch);
    assert.equal(response.headers.get("x-other-collection"), null);
    assert.equal(response.headers.get("x-canary-label"), null, "request header isn't a configured response header");
  });
}

test("an encoded request receives its own rules without letting one redirect the browser elsewhere", async () => {
  const ask = async (label: string) => runNextPipeline(
    new Request("https://example.test/%66olio?edition=2", { headers: { "x-label": label } }),
    { config: { async headers() { return [
      { source: "/:path*", headers: [
        { key: "Location", value: "/elsewhere" }, { key: "Refresh", value: "0;url=/elsewhere" },
        { key: "Content-Length", value: "999" }, { key: "Cache-Control", value: "private, no-store" },
        { key: "Set-Cookie", value: "a=1" }, { key: "Set-Cookie", value: "b=2" },
      ] },
      { source: "/:path*", has: [{ type: "header", key: "x-label", value: "green" }], headers: [{ key: "X-Tint", value: "lime" }] },
      { source: "/folio", headers: [{ key: "X-Only-At-Destination", value: "yes" }] },
    ]; } } }, () => assert.fail("redirect must precede handler"));
  for (const label of ["green", "blue"]) {
    const response = await ask(label);
    assert.equal(response.status, 308);
    assert.equal(response.headers.get("location"), "/folio?edition=2");
    assert.equal(response.headers.get("refresh"), "0;url=/folio?edition=2");
    assert.equal(response.headers.get("content-length"), null);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(response.headers.getSetCookie(), ["a=1", "b=2"]);
    assert.equal(response.headers.get("x-tint"), label === "green" ? "lime" : null);
    assert.equal(response.headers.get("x-only-at-destination"), null);
  }
});

test("a bad header on the spelling redirect fails closed instead of omitting policy", async () => {
  const response = await runNextPipeline(new Request("https://example.test/%66olio", { headers: { cookie: "who=%E6%9D%B1" } }),
    { config: { async headers() { return [{ source: "/:path*", has: [{ type: "cookie", key: "who" }], headers: [{ key: "X-Who", value: ":who" }] }]; } } },
    () => assert.fail("no handler"));
  assert.equal(response.status, 500);
  assert.equal(response.headers.get("cache-control"), "no-store");
  assert.equal(response.headers.get("location"), null);
});
