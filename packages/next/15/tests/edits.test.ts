// Edit helpers: each returns changes, and the step commits them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf, errorOf } from "./harness.ts";

// --------------------------------------------------- movePagesRouteToApp ---

test("a plain pages page moves to app/<path>/page.tsx as a client component", async () => {
  const target = app({ "pages/about.tsx": `import { Card } from "../components/card";\nexport default function About() { return <Card />; }`, "components/card.tsx": "export function Card() {}" });
  const changes = await changesOf(() => commitChanges(next().movePagesRouteToApp(parseFile("pages/about.tsx").root())), target);
  assert.equal(changes["app/about/page.tsx"], `"use client";\nimport { Card } from "../../components/card";\nexport default function About() { return <Card />; }`);
});

test("a page with getServerSideProps can't move, and the error says why", async () => {
  const target = app({ "pages/p.tsx": `export default function P() {}\nexport async function getServerSideProps() { return { props: {} }; }` });
  assert.match(await errorOf(() => next().movePagesRouteToApp(parseFile("pages/p.tsx").root()), target), /getServerSideProps at pages\/p\.tsx:2/);
});

test("a page that uses next/router can't move", async () => {
  const target = app({ "pages/p.tsx": `import { useRouter } from "next/router";\nexport default function P() { useRouter(); }` });
  assert.match(await errorOf(() => next().movePagesRouteToApp(parseFile("pages/p.tsx").root()), target), /next\/router \(useRouter\)/);
});

test("canMovePagesRouteToApp is false for _app", async () => {
  const target = app({ "pages/_app.tsx": `export default function App({ Component, pageProps }) { return <Component {...pageProps} />; }` });
  const changes = await changesOf(() => { if (next().canMovePagesRouteToApp(parseFile("pages/_app.tsx").root())) commitChanges([]); else throw new Error("blocked"); }, target).catch((e) => e.message);
  assert.equal(changes, "blocked");
});

// ------------------------------------------------------ awaitRequestApis ---

test("awaitRequestApis puts ; before a statement it starts with ( after a line with no semicolon", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  cookies().set("x", "y")\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  ;(await cookies()).set("x", "y")\n}\n`);
});

test("awaitRequestApis with unwrapProps awaits destructured params once into a local", async () => {
  const target = app({ "app/[slug]/page.tsx": `export default function Page({ params, searchParams: q }) {\n  const x = params.slug;\n  return <p>{x}{q.filter}</p>;\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/[slug]/page.tsx").root(), { unwrapProps: true })), target);
  assert.equal(changes["app/[slug]/page.tsx"], `export default async function Page({ params: nextParams, searchParams: nextSearchParams }) {\n  const params = await nextParams;\n  const q = await nextSearchParams;\n  const x = params.slug;\n  return <p>{x}{q.filter}</p>;\n}\n`);
});

test("awaitRequestApis with unwrapProps awaits in place when params goes to a component or the page is called locally", async () => {
  const target = app({
    "app/[a]/page.tsx": `export default function Page({ params }) {\n  return <C id={params.id} params={params} />;\n}\n`,
    "app/[b]/page.tsx": `export default function Page({ params }) {\n  return <p>{params.id}</p>;\n}\nconst preview = () => Page({ params: { id: "x" } });\n`,
  });
  const changes = await changesOf(() => {
    for (const f of ["app/[a]/page.tsx", "app/[b]/page.tsx"]) commitChanges(next().awaitRequestApis(parseFile(f).root(), { unwrapProps: true }));
  }, target);
  assert.equal(changes["app/[a]/page.tsx"], `export default async function Page({ params }) {\n  return <C id={(await params).id} params={params} />;\n}\n`);
  assert.equal(changes["app/[b]/page.tsx"], `export default async function Page({ params }) {\n  return <p>{(await params).id}</p>;\n}\nconst preview = () => Page({ params: { id: "x" } });\n`);
});

// ----------------------------------------------------- promiseRouteProps ---

test("promiseRouteProps wraps inline params and searchParams types in Promise", async () => {
  const target = app({
    "app/[slug]/page.tsx": `export default function Page({ params }: { params: { slug: string }; searchParams: Promise<{ q: string }>; title: string }) { return null; }\n`,
    "app/api/[id]/route.ts": `export async function GET(req: Request, ctx: { params: { id: string } }) { return new Response((await ctx.params).id); }\n`,
  });
  const changes = await changesOf(() => {
    for (const f of ["app/[slug]/page.tsx", "app/api/[id]/route.ts"]) commitChanges(next().promiseRouteProps(parseFile(f).root()));
  }, target);
  assert.deepEqual(changes, {
    "app/[slug]/page.tsx": `export default function Page({ params }: { params: Promise<{ slug: string }>; searchParams: Promise<{ q: string }>; title: string }) { return null; }\n`,
    "app/api/[id]/route.ts": `export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) { return new Response((await ctx.params).id); }\n`,
  });
});

test("promiseRouteProps rewrites a local type's annotation, not the type, keeping readonly and ?", async () => {
  const target = app({ "app/page.tsx": `interface Props {\n  readonly searchParams?: Record<string, string>;\n  title: string;\n}\nexport default function Page(props: Props) { return null; }\n` });
  const changes = await changesOf(() => commitChanges(next().promiseRouteProps(parseFile("app/page.tsx").root())), target);
  assert.equal(changes["app/page.tsx"], `interface Props {\n  readonly searchParams?: Record<string, string>;\n  title: string;\n}\nexport default function Page(props: Omit<Props, "searchParams"> & { readonly searchParams?: Promise<Props["searchParams"]> }) { return null; }\n`);
});

test("promiseRouteProps leaves imported and generic types, client components, pages called locally and other files", async () => {
  const target = app({
    "app/a/page.tsx": `import type { Props } from "./types";\nexport default function Page(props: Props) { return null; }\n`,
    "app/b/page.tsx": `type P<T> = { params: T };\nexport default function Page(props: P<{ id: string }>) { return null; }\n`,
    "app/c/page.tsx": `"use client";\nexport default function Page(props: { params: { id: string } }) { return null; }\n`,
    "app/d/page.tsx": `export default function Page(props: { params: { id: string } }) { return null; }\nexport const preview = () => Page({ params: { id: "x" } });\n`,
    "lib/x.tsx": `export default function Page(props: { params: { id: string } }) { return null; }\n`,
  });
  const changes = await changesOf(() => {
    for (const f of ["app/a/page.tsx", "app/b/page.tsx", "app/c/page.tsx", "app/d/page.tsx", "lib/x.tsx"]) commitChanges(next().promiseRouteProps(parseFile(f).root()));
  }, target);
  assert.deepEqual(changes, {});
});

test("an arrow page made async keeps its rewritten props type", async () => {
  const target = app({ "app/[slug]/page.tsx": `export default ({ params }: { params: { slug: string } }) => <p>{params.slug}</p>;\n` });
  const changes = await changesOf(() => {
    const root = parseFile("app/[slug]/page.tsx").root();
    commitChanges([...next().promiseRouteProps(root), ...next().awaitRequestApis(root)]);
  }, target);
  assert.equal(changes["app/[slug]/page.tsx"], `export default async ({ params }: { params: Promise<{ slug: string }> }) => <p>{(await params).slug}</p>;\n`);
});

test("awaitRequestApis adds no ; after a statement that has one, or inside an expression", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  cookies().set("x", "y")\n  const b = 2\n  f(cookies().get("x"))\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  (await cookies()).set("x", "y")\n  const b = 2\n  f((await cookies()).get("x"))\n}\n`);
});
