import assert from "node:assert/strict";
import { test } from "node:test";
import { pathRegExp } from "../src/regexp.ts";

// Expected values are what path-to-regexp 0.1.12 (Express 4's) returns.
test("a route path compiles to Express 4's regex, case-insensitive, with an optional trailing slash", () => {
  assert.deepEqual(pathRegExp("/users/:id(\\d+)"), {
    source: "^\\/users(?:\\/(\\d+))\\/?$".replace(/\\\//g, "/"),
    flags: "i",
    keys: [{ name: "id", optional: false, offset: 7 }],
  });
});

test("a use() path matches a prefix", () => {
  assert.equal(pathRegExp("/api", { end: false }).source, "^/api/?(?=/|$)");
});

test("strict and case-sensitive routing change the tail and the flags", () => {
  assert.deepEqual([pathRegExp("/a", { strict: true, sensitive: true }).source, pathRegExp("/a", { sensitive: true }).flags], ["^/a$", ""]);
});

test("keys number `*` and unnamed groups after the names, in group order", () => {
  assert.deepEqual(pathRegExp("/:file(*)/x/*").keys.map((k) => k.name), ["file", 0, 1]);
});
