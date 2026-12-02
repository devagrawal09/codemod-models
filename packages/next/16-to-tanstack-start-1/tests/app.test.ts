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

test("a tsconfig.json with block comments and comments after values keeps its options", async () => {
  const out = await migrate({
    "tsconfig.json": `{\n  /* Paths */\n  "compilerOptions": {\n    "strict": true, // always\n    "paths": { "@/*": ["./src/*"] },\n  },\n}\n`,
  });
  const tsconfig = JSON.parse(out["tsconfig.json"]!);
  assert.deepEqual([tsconfig.compilerOptions.strict, tsconfig.compilerOptions.paths["@/*"]], [true, ["./src/*"]]);
});

test("an older @vitejs/plugin-react on the same major is raised to the one Start's plugins need", async () => {
  const out = await migrate({ "package.json": manifest({ devDependencies: { "@vitejs/plugin-react": "6.0.5" } }) });
  assert.equal(JSON.parse(out["package.json"]!).devDependencies["@vitejs/plugin-react"], "6.3.0");
});

test("a route param whose name isn't an identifier is quoted in the page's params", async () => {
  const out = await migrate({ "app/sign-in/[[...sign-in]]/page.tsx": `export default async function SignIn({ params }: { params: Promise<{ "sign-in"?: string[] }> }) {\n  return <p>{(await params)["sign-in"]}</p>;\n}\n` });
  assert.match(out["src/routes/sign-in/index.tsx"]!, /Promise\.resolve\(\{ "sign-in": undefined \}\)/);
});

test("a root layout under [locale] stays a layout route, and the root renders the document with its lang", async () => {
  const out = await migrate({
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "app/[locale]/layout.tsx": `export default async function LocaleLayout({ children, params }: { children: React.ReactNode; params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  return (
    <html lang={locale}>
      <body>{children}</body>
    </html>
  );
}
`,
    "app/[locale]/page.tsx": `export default function Home() {\n  return <h1>Home</h1>;\n}\n`,
  });
  assert.match(out["src/routes/__root.tsx"]!, /const \{ locale \} = useParams\(\{ strict: false \}\) as Record<string, string>;\n  return \(\n    <html lang=\{locale\}>/);
  assert.ok(out["src/routes/$locale/route.tsx"]);
  assert.doesNotMatch(out["app/[locale]/layout.tsx"]!, /<html/);
});

test("vite.config loads the .env files before next.config's imports run", async () => {
  const out = await migrate({ "next.config.ts": `import "./env";\nexport default {};\n`, "env.ts": "export {};\n" });
  assert.match(out["vite.config.ts"]!, /^\/\/ Written by[^\n]*\n\/\/[^\n]*\nimport "\.\/src\/start\/load-env";\n/);
});

test("a synchronous page renders as an element, so the hooks it calls run inside React", async () => {
  const out = await migrate({ "app/about/page.tsx": `export default function About() {\n  return <h1>About</h1>;\n}\n` });
  assert.match(out["src/routes/about/index.tsx"]!, /const page = <Page \/>;/);
});

test("an async page is awaited in the loader, so its notFound() and redirect() reach TanStack", async () => {
  const out = await migrate({ "app/about/page.tsx": `export default async function About() {\n  return <h1>About</h1>;\n}\n` });
  assert.match(out["src/routes/about/index.tsx"]!, /const page = await Page\(\);/);
});

test("props for a page whose props type the workflow can't read are cast to that type", async () => {
  const out = await migrate({
    "app/[slug]/page.tsx": `type Props = { params: Promise<{ slug: string }> };\n\nexport default async function Post(props: Props) {\n  const { slug } = await props.params;\n  return <h1>{slug}</h1>;\n}\n`,
  });
  assert.match(out["src/routes/$slug/index.tsx"]!, /Page\(\(\{ params: [^\n]*searchParams: [^\n]* as Props\)\)/);
});

test("a tsconfig path with a longer prefix comes before a shorter one in Vite's aliases", async () => {
  const out = await migrate({
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./src/*"], "@/public/*": ["./public/*"] } } }),
  });
  const config = out["vite.config.ts"]!;
  assert.ok(config.indexOf("^@\\/public\\/(.*)$") < config.indexOf("^@\\/(.*)$"));
});

test("the built server loads the .env files when it starts, before the app's modules", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /plugins: \["\.\/src\/start\/runtime-env\.ts"/);
  assert.match(out["src/start/runtime-env.ts"]!, /process\.loadEnvFile/);
});

test("next.config's turbopack.resolveAlias entries are Vite aliases", async () => {
  const out = await migrate({});
  assert.match(out["vite.config.ts"]!, /alias: \[\n\s*\.\.\.turbopackAliases\(\),/);
});
