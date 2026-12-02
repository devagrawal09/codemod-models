import assert from "node:assert/strict";
import { test } from "node:test";
import { joinPath, parsePath, pathParams } from "../src/paths.ts";

test("`:name` is a param with the `/` before it as its prefix", () => {
  assert.deepEqual(parsePath("/users/:id"), [
    { type: "text", value: "/users" },
    { type: "param", name: "id", prefix: "/", pattern: null, optional: false, repeat: false, restIndex: null },
  ]);
});

const cases: [string, string, unknown][] = [
  ["`:name?` is an optional param", "/:id?", { type: "param", name: "id", prefix: "/", pattern: null, optional: true, repeat: false, restIndex: null }],
  ["`.:name` takes `.` as its prefix", "/file.:ext", { type: "param", name: "ext", prefix: ".", pattern: null, optional: false, repeat: false, restIndex: null }],
  ["`:name(regex)` keeps the regex as the param's pattern", "/:id(\\d+)", { type: "param", name: "id", prefix: "/", pattern: "\\d+", optional: false, repeat: false, restIndex: null }],
  ["`:name*` takes one segment and numbers the segments after it", "/:path*", { type: "param", name: "path", prefix: "/", pattern: null, optional: false, repeat: true, restIndex: 0 }],
];
for (const [name, path, param] of cases) {
  test(name, () => assert.deepEqual(parsePath(path).find((t) => t.type === "param"), param));
}

test("`*` is a wildcard numbered among the unnamed captures", () => {
  assert.deepEqual(parsePath("/files/*/raw/*"), [
    { type: "text", value: "/files/" },
    { type: "wildcard", index: 0 },
    { type: "text", value: "/raw/" },
    { type: "wildcard", index: 1 },
  ]);
});

test("a char followed by `?` and a plain group followed by `?` are optional text; the group also captures", () => {
  assert.deepEqual(parsePath("/ab?cd(ef)?"), [
    { type: "text", value: "/a" },
    { type: "optionalText", value: "b", index: null },
    { type: "text", value: "cd" },
    { type: "optionalText", value: "ef", index: 0 },
  ]);
});

test("other regular-expression syntax is kept as regex, with the char a quantifier applies to", () => {
  assert.deepEqual(parsePath("/ab+cd/[0-9]{2}"), [
    { type: "text", value: "/a" },
    { type: "regex", source: "b+" },
    { type: "text", value: "cd/" },
    { type: "regex", source: "[0-9]{2}" },
  ]);
});

test("a group right after `/` is non-capturing, as Express 4 makes it", () => {
  assert.deepEqual(parsePath("/(a|b)/x")[1], { type: "regex", source: "(?:a|b)" });
});

test("an escaped char is literal text", () => {
  assert.deepEqual(parsePath("/v1\\.0"), [{ type: "text", value: "/v1.0" }]);
});

// Checked against path-to-regexp 0.1.12's keys.
for (const [path, keys] of [
  ["/:a/*/(x)?/:b(\\d+)/*", ["a", 0, "b", 1]],
  ["/ab(cd)?e/*", [0, 1]],
  ["/:path*/x/*", ["path", 0, 1]],
  ["/x/(a)(b)/*", [0, 1]],
] as const) {
  test(`req.params keys are names and numbers in path order: ${path}`, () => assert.deepEqual(pathParams(path), keys));
}

test("joinPath joins mount paths and route paths with one slash, and `/` adds nothing", () => {
  assert.deepEqual([joinPath("/api", "/users/"), joinPath("/", "/"), joinPath("/api/", "v1", "/"), joinPath("/a", "*")], ["/api/users/", "/", "/api/v1", "/a/*"]);
});
