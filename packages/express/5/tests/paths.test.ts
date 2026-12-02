import assert from "node:assert/strict";
import { test } from "node:test";
import { formatPath, isPlainPath, joinPath, parsePath, pathParams } from "../src/paths.ts";

test("`:name` is a param and the text around it stays text", () => {
  assert.deepEqual(parsePath("/users/:id/edit"), [
    { type: "text", value: "/users/" },
    { type: "param", name: "id" },
    { type: "text", value: "/edit" },
  ]);
});

test("`*name` is a wildcard: one or more segments, into an array", () => {
  assert.deepEqual(parsePath("/files/*rest"), [{ type: "text", value: "/files/" }, { type: "wildcard", name: "rest" }]);
});

test("`{...}` is an optional group, and groups nest", () => {
  assert.deepEqual(parsePath("/users{/:id{.:format}}"), [
    { type: "text", value: "/users" },
    { type: "group", tokens: [{ type: "text", value: "/" }, { type: "param", name: "id" }, { type: "group", tokens: [{ type: "text", value: "." }, { type: "param", name: "format" }] }] },
  ]);
});

test("a quoted name may hold any characters", () => {
  assert.deepEqual(parsePath('/:"user-id"'), [{ type: "text", value: "/" }, { type: "param", name: "user-id" }]);
});

test("a backslash escapes the next character into text", () => {
  assert.deepEqual(parsePath("/price\\:usd\\(x\\)"), [{ type: "text", value: "/price:usd(x)" }]);
});

for (const [path, message] of [
  ["/:id?", "unexpected ? at 4"],
  ["/ab+cd", "unexpected + at 3"],
  ["/:id(\\d+)", "unexpected ( at 4"],
  ["/*", "* without a name at 1"],
  ["/{:id", "missing }"],
] as const) {
  test(`throws, as Express 5 does when the route is added, on ${path}`, () => {
    assert.throws(() => parsePath(path), { message: `"${path}" is not an Express 5 path: ${message}` });
  });
}

test("formatPath writes tokens back, escaping text and quoting names that aren't identifiers", () => {
  assert.equal(formatPath([{ type: "text", value: "/a+b/" }, { type: "param", name: "user-id" }, { type: "group", tokens: [{ type: "text", value: "/" }, { type: "wildcard", name: "rest" }] }]), '/a\\+b/:"user-id"{/*rest}');
});

test("formatPath(parsePath(p)) is p for a path without needless escapes", () => {
  for (const p of ["/users/:id", "/files/*rest", "/a{/:b}", '/:"x-y"', "/price\\:usd"]) assert.equal(formatPath(parsePath(p)), p);
});

test("pathParams lists req.params names, with optional ones and wildcards marked", () => {
  assert.deepEqual(pathParams("/:org/files{/*rest}"), [
    { name: "org", optional: false, wildcard: false },
    { name: "rest", optional: true, wildcard: true },
  ]);
});

test("isPlainPath is true only for text and params, and false for what doesn't parse", () => {
  assert.deepEqual(["/a/:b", "/a/*c", "/a{/:b}", "/a/:b?"].map(isPlainPath), [true, false, false, false]);
});

test("joinPath joins mount paths as Express does", () => {
  assert.deepEqual([joinPath("/", "/a"), joinPath("/api", "/users"), joinPath("/api/", "/x"), joinPath("/", "/")], ["/a", "/api/users", "/api/x", "/"]);
});
