import assert from "node:assert/strict";
import { test } from "node:test";
import { outputOf } from "./harness.ts";

test("point out proxy rewrites whose public paths need a browser check", async () => {
  const flags = async (body: string) => (await outputOf({
    "proxy.ts": `import { NextResponse } from "next/server";
export function proxy(request) {
  ${body}
}`,
  })).flagged.filter(flag => flag.file === "proxy.ts" && flag.why.includes("public mount"));
  const [rewrite] = await flags(`return NextResponse.rewrite(new URL("/catalog/items", request.url));`);
  assert.equal(rewrite?.line, 3);
  assert.match(rewrite.why, /query.*404/);
  assert.deepEqual(await flags(`// NextResponse.rewrite(url)\n  return NextResponse.next();`), []);
});
