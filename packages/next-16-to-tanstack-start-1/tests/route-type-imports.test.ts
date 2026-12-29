import assert from "node:assert/strict";
import { test } from "node:test";
import { Linter } from "eslint";
import tseslint from "typescript-eslint";

import { PAGE, migrate } from "./harness.ts";

test("route writers type server sources through erased imports without changing their runtime loading", async () => {
  const withProps = `export default async function Page({ searchParams }: { searchParams: Promise<{ q: string }> }) {
    return <p>{(await searchParams).q}</p>;
  }`;
  const out = await migrate({
    "app/page.tsx": withProps,
    "app/shop/layout.tsx": `export default function Shop({ children, panel }: { children: React.ReactNode; panel: React.ReactNode }) {
      return <div>{children}{panel}</div>;
    }`,
    "app/shop/page.tsx": PAGE,
    "app/shop/@panel/default.tsx": "export default function Default() { return null; }",
    "app/shop/@panel/first/page.tsx": withProps,
    "app/shop/@panel/second/page.tsx": withProps,
    "app/shop/@panel/plain/page.tsx": PAGE,
    "app/shop/@panel/client/page.tsx": `"use client";\n${PAGE}`,
    "app/client/layout.tsx": `"use client";
      export default function Layout({ children }: { children: React.ReactNode }) { return <div>{children}</div>; }`,
    "app/client/page.tsx": PAGE,
    "app/api/check/route.ts": "export function GET() { return new Response('ok'); }",
    "app/robots.ts": "export default function robots() { return { rules: { userAgent: '*', allow: '/' } }; }",
    "app/sitemap.xml": "<urlset />",
  });

  const linter = new Linter();
  const route = (file: string) => {
    const source = out[file];
    assert.ok(source, file);
    const messages = linter.verify(source, [{
      files: ["**/*.{ts,tsx}"],
      languageOptions: { parser: tseslint.parser },
      plugins: { "@typescript-eslint": tseslint.plugin },
      rules: {
        "@typescript-eslint/ban-ts-comment": "error",
        "@typescript-eslint/consistent-type-imports": "error",
        "@typescript-eslint/no-unused-vars": "error",
      },
    }], { filename: file });
    assert.deepEqual(messages.map(({ ruleId, message }) => `${ruleId}: ${message}`), [], file);
    return source;
  };

  const home = route("src/routes/index.tsx");
  assert.match(route("src/routes/__root.tsx"), /nextToStartContext\?: typeof \w+/);
  const plugin = route("src/start/server-function-pages.ts");
  assert.match(plugin, /import type \{[^}]*createIdResolver[^}]*\} from "vite"/);
  assert.doesNotMatch(plugin, /^import (?!type\b).* from "vite"/m);
  assert.match(home, /import type PageSource from "\.\.\/\.\.\/app\/page";/);
  assert.match(home, /Parameters<typeof PageSource>/);
  assert.match(home, /import Page from "\.\.\/\.\.\/app\/page";/);
  assert.match(home, /\.handler\(async [^]*?const page = await settle\(Page\(/);
  assert.doesNotMatch(route("src/routes/shop/index.tsx"), /import type PageSource|type Props =/);

  assert.match(route("src/routes/shop/route.tsx"), /Parameters<typeof LayoutSource>/);
  assert.match(route("src/routes/client/route.tsx"), /Parameters<typeof LayoutSource>/);

  const slots = route("src/routes/shop/-slots.tsx");
  assert.equal(slots.match(/^import type Page\d+Source from /gm)?.length, 2);
  for (const [, page, specifier] of slots.matchAll(/^import type (Page\d+)Source from ("[^"]+");$/gm)) {
    assert.ok(slots.includes(`import ${page} from ${specifier};`), slots);
    assert.ok(slots.includes(`type ${page}Props = Parameters<typeof ${page}Source>`), slots);
  }
  assert.doesNotMatch(slots, /^import type .*\/(?:client|plain)\/page";$/m);

  for (const [file, name] of [
    ["src/routes/api/check/route.ts", "api/check/route"],
    ["src/routes/robots[.]txt.ts", "robots"],
  ] as const) {
    const handler = route(file);
    assert.match(handler, /^import type \* as HandlerSource from "\.\./m);
    assert.match(handler, /loadHandler\(\): Promise<typeof HandlerSource>/);
    assert.match(handler, /import\.meta\.viteRsc\.loadModule\("rsc",/);
    assert.ok(out["src/start/rsc-requests.ts"]?.includes(`() => import("../../app/${name}")`));
    assert.doesNotMatch(handler, /^import (?!type\b).*\/app\//m);
  }
  assert.doesNotMatch(route("src/routes/sitemap[.]xml.ts"), /HandlerSource|loadHandler/);
});
