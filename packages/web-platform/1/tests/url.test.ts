import assert from "node:assert/strict";
import { test } from "node:test";
import { urlFieldText, urlPathAndSearchText, urlQueryText, urlSearchParamText, urlText } from "../src/index.ts";
import { edit } from "./helpers.ts";

test("URL builders produce reads using caller-selected fallback expressions", () => {
  assert.equal(urlText({ input: "whole" }), "new URL(whole)");
  const url = urlText({ input: "path", base: "origin", constructorRef: "globalThis.URL" });
  assert.equal(url, "new globalThis.URL(path, origin)");
  assert.equal(urlFieldText(url, "port", "null"), "(new globalThis.URL(path, origin).port || null)");
  assert.equal(urlQueryText("url"), "url.search.slice(1)");
  assert.equal(urlSearchParamText("url", 'a"b', "void 0"), '(url.searchParams.get("a\\"b") ?? void 0)');
  assert.equal(urlPathAndSearchText("make()", "u", '"?"'), '((u = make()) => u.pathname + (u.search || "?"))()');
});

test("replaceWithUrl returns a committable edit", async () => {
  const output = await edit("const url = old(path);\n", `
    const call = root.find("old($ARG)");
    return [wp.replaceWithUrl(call, { input: call.getMatch("ARG").text(), base: "origin" })];
  `);
  assert.equal(output, "const url = new URL(path, origin);\n");
});
