import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { migrate, PAGE } from "./harness.ts";

const order = `export default [{
  files: ["**/*.{js,jsx,ts,tsx}"],
  rules: { "import/order": ["error", {
    groups: ["builtin", "external", "internal", ["parent", "sibling"], "index", "type"],
    alphabetize: { order: "desc", caseInsensitive: true },
    "newlines-between": "always"
  }]}
}];`;

test("a rewritten app import gets both spacing changes without moving app runtime or startup imports", async () => {
  const widget = [
    '"use client";',
    'import { version } from "react";',
    'import Image from "next/image";',
    "",
    'import Value from "./value";',
    "export const witness = [version, Image, Value];",
    "",
  ].join("\n");
  const fixture = {
    "package.json": JSON.stringify({
      name: "start-app", type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
    }),
    "app/page.tsx": PAGE,
    "app/widget.tsx": widget,
    "app/value.ts": 'export default "value";',
    "instrumentation.ts": 'import Image from "next/image";\nimport { version } from "react";\nexport function register(){ return [Image, version] && undefined; }',
  };
  const plain = await migrate(fixture);
  const styled = await migrate({ ...fixture, "eslint.config.mjs": order });
  const withoutImage = (text: string) => text.replace(/^import Image .*$/m, "");
  assert.match(styled["app/widget.tsx"]!, /from "react";\n\nimport Image from "[^"]*\/start\/next\/image";\nimport Value from "\.\/value";/);
  assert.equal(withoutImage(styled["app/widget.tsx"]!).replace(/\n{2,}/g, "\n"),
    withoutImage(plain["app/widget.tsx"]!).replace(/\n{2,}/g, "\n"));
  assert.equal(typeof plain["instrumentation.ts"], "string");
  assert.equal(typeof plain["src/router.tsx"], "string");
  assert.equal(styled["instrumentation.ts"], plain["instrumentation.ts"]);
  assert.equal(styled["src/router.tsx"], plain["src/router.tsx"]);
});

test("the generated root places explicit type imports without moving its runtime imports", async () => {
  const fixture = { "app/page.tsx": PAGE };
  const plain = await migrate(fixture);
  const styled = await migrate({ ...fixture, "eslint.config.mjs": order });
  const root = "src/routes/__root.tsx";
  const imports = (text: string) => text.match(/^import .*;$/gm) ?? [];
  const values = (text: string) => imports(text).filter(line => !line.startsWith("import type "));
  const active = imports(styled[root]!);
  assert.ok(active.some(line => line.startsWith("import type ")));
  assert.ok(active.findIndex(line => line.startsWith("import type ")) >= values(styled[root]!).length);
  assert.deepEqual(values(styled[root]!), values(plain[root]!));
});

test("unsupported policy never changes writer output", async () => {
  const fixture = { "app/page.tsx": PAGE, "app/image.ts": 'export { default } from "next/image";' };
  const plain = await migrate(fixture);
  const unknown = await migrate({
    ...fixture, "eslint.config.mjs": order.replace('order: "desc"', "order: computedOrder"),
  });
  for (const file of ["src/routes/__root.tsx", "src/routes/index.tsx", "app/image.ts", "src/start/next/headers.ts"]) {
    assert.equal(typeof plain[file], "string", file);
    assert.equal(unknown[file], plain[file], file);
  }
});

// Full output of the same synthetic page via the pre-spacing writer.
// In these fixtures no pure/runtime or owned type relocation is applicable.
const legacyCases: Record<string, { options: unknown; route: string }> = JSON.parse(readFileSync(
  new URL("./fixtures/legacy-import-policy-pre-spacing.json", import.meta.url), "utf8",
));
for (const [name, { options, route }] of Object.entries(legacyCases)) {
  test(`legacy library import order matches the pre-spacing writer byte for byte: ${name}`, async () => {
    const out = await migrate({
      "app/page.tsx": PAGE,
      "eslint.config.mjs": `export default [{files:['**/*.{js,jsx,ts,tsx}'],rules:{'import/order':${JSON.stringify(["error", options])}}}];`,
    });
    // Keep the pre-spacing import snapshot intact. The only new bytes in
    // these routes are the query key and the server-loader preload policy.
    const expected = route.replace('createFileRoute("/")({\n  loader: ', `createFileRoute("/")({
  loaderDeps: ({ search }) => ({ search }),
  preload: false,
  loader: `);
    assert.notEqual(expected, route);
    assert.equal(out["src/routes/index.tsx"], expected);
  });
}
