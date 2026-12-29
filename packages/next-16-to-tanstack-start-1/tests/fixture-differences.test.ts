import assert from "node:assert/strict";
import test from "node:test";
import { acceptsDifference } from "./tools/fixture-differences.mjs";

test("a pinned difference must match both complete lists and the exact path", () => {
  const at = "browser./missing.tags";
  const canonical = "canonical=https://example.test/missing";
  const expected = [canonical, "robots=noindex", "robots=noindex, nofollow"];
  const actual = [canonical, "robots=noindex, nofollow"];
  const rule = { at, exact: { expected, actual } };
  assert.ok(acceptsDifference(rule, at, [...expected], [...actual]));
  for (const [before, after] of [
    [expected, [canonical]], [expected, ["canonical=https://example.test/", actual[1]]],
    [expected, expected], [actual, actual], [[...expected, "robots=noindex"], actual],
    [[canonical, "robots=noindex", "robots=noindex, follow"], actual],
    [expected, [...actual, "robots=noarchive"]], [expected, [canonical, "robots=index"]],
  ]) assert.ok(!acceptsDifference(rule, at, before, after));
  assert.ok(!acceptsDifference(rule, "browser./real.tags", expected, actual));
  assert.ok(!acceptsDifference(rule, at + ".nested", expected, actual));
  assert.ok(!acceptsDifference({ ...rule, at: "browser.*.tags" }, at, expected, actual));
  assert.ok(acceptsDifference({ at: "browser.*" }, at, expected, actual));
});
