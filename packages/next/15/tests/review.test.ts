import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf } from "./harness.ts";

test("awaitRequestApis guards a new statement after an unbraced if, loop or label", async () => {
  const path = "app/api/route.ts";
  for (const before of [
    'if (!ok()) return new Response("no")',
    'if (ok()) pass(); else fail()',
    'for (const x of items) prepare(x)',
    'while (ok()) prepare()',
    'label: prepare()',
    'const setup = function () {}',
  ]) {
    const input = `import { cookies } from "next/headers";\nexport function GET() {\n  ${before}\n  cookies().delete("s")\n}`;
    const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/api/route.ts").root())), app({ [path]: input }));
    assert.equal(changes[path], input.replace("function GET", "async function GET").replace('cookies().delete', ';(await cookies()).delete'));
  }
});

test("the ASI guard doesn't split an unbraced body or insert a semicolon after a block", async () => {
  const path = "app/api/route.ts";
  const input = 'import { cookies } from "next/headers";\nexport function GET() {\n  if (!ok()) cookies().delete("s")\n  if (ok()) { prepare() }\n  cookies().delete("t")\n}';
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/api/route.ts").root())), app({ [path]: input }));
  assert.equal(changes[path], input.replace("function GET", "async function GET").replaceAll("cookies().delete", "(await cookies()).delete"));
});
