import { test } from "node:test";
import assert from "node:assert/strict";

import { manifest, migrate } from "./harness.ts";

test("a module-level value the <body> attributes read moves to the root route", async () => {
  const out = await migrate({
    "app/layout.tsx": `const theme = "dark";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={theme}>{children}</body>
    </html>
  );
}
`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /\nconst theme = "dark";\n[\s\S]*<body className=\{theme\}>/);
  assert.doesNotMatch(out["app/layout.tsx"]!, /const theme/);
});

test("a module-level value the layout still reads stays in the layout too", async () => {
  const out = await migrate({
    "app/layout.tsx": `const theme = "dark";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className={theme}><main data-theme={theme}>{children}</main></body>
    </html>
  );
}
`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /\nconst theme = "dark";\n/);
  assert.match(out["app/layout.tsx"]!, /^const theme = "dark";/);
});

test("server.ts runs proxy.ts's named proxy export", async () => {
  const out = await migrate({
    "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() {\n  return NextResponse.next();\n}\n`,
  });
  assert.match(out["src/server.ts"]!, /const proxy = defaultProxy \?\? namedProxy \?\? middleware;/);
  assert.match(out["src/server.ts"]!, /import \* as proxyModule from "\.\.\/proxy";/);
});

test("a package that isn't an ES module gets vite.config.mts, which Vite loads as ESM", async () => {
  const out = await migrate({ "package.json": manifest({ type: undefined }) });
  assert.ok(out["vite.config.mts"]);
  assert.equal(out["vite.config.ts"], undefined);
});

test("React 18 and its types go to React 19", async () => {
  const out = await migrate({
    "package.json": manifest({ dependencies: { next: "16.2.0", react: "^18", "react-dom": "^18" }, devDependencies: { "@types/react": "^18", "@types/react-dom": "^18" } }),
  });
  const pkg = JSON.parse(out["package.json"]!);
  assert.deepEqual([pkg.dependencies.react, pkg.dependencies["react-dom"], pkg.devDependencies["@types/react"], pkg.devDependencies["@types/react-dom"]], ["19.2.7", "19.2.7", "^19.2.0", "^19.2.0"]);
});

test("next/form imports go to the stand-in", async () => {
  const out = await migrate({
    "app/search.tsx": `import Form from "next/form";\nexport const Search = () => <Form action="/search"><input name="q" /></Form>;\n`,
  });
  assert.match(out["app/search.tsx"]!, /^import Form from "\.\.\/src\/start\/next\/form";/);
});

test("a .js module's next/* imports are rewritten too", async () => {
  const out = await migrate({
    "lib/nav.js": `import Link from "next/link";\nexport { Link };\n`,
  });
  assert.equal(out["lib/nav.js"], `import Link from "../src/start/next/link";\nexport { Link };\n`);
});
