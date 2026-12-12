// Edit helpers: each returns changes, and the step commits them.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, changesOf, errorOf } from "./harness.ts";

// ------------------------------------------------------------ moveRoute ---

const blog = app({
  "app/blog/[slug]/page.tsx": `import { Post } from "./post";\nimport { db } from "../../../lib/db";\nexport default function Page() { return <Post />; }`,
  "app/blog/[slug]/post.tsx": `export function Post() { return null; }`,
  "app/page.tsx": `import Link from "next/link";\nimport { Post } from "./blog/[slug]/post";\nexport default function Home() { return <Link href="/blog/hello?ref=home">x</Link>; }`,
  "lib/db.ts": `export const db = {};`,
});

test("moveRoute moves every file of the route's folder", async () => {
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]")), blog);
  assert.deepEqual(Object.keys(changes).filter((f) => f.includes("[slug]")).sort(), [
    "app/blog/[slug]/page.tsx", "app/blog/[slug]/post.tsx", "app/posts/[slug]/page.tsx", "app/posts/[slug]/post.tsx",
  ]);
});

test("moveRoute fixes relative imports that leave the moved folder", async () => {
  const target = app({ ...blog, "app/blog/[slug]/page.tsx": `import { db } from "../../../lib/db";\nexport default function Page() {}` });
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/news/2024/[slug]")), target);
  assert.match(changes["app/news/2024/[slug]/page.tsx"]!, /from "\.\.\/\.\.\/\.\.\/\.\.\/lib\/db"/);
});

test("moveRoute keeps imports between moved files as they are", async () => {
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]")), blog);
  assert.match(changes["app/posts/[slug]/page.tsx"]!, /from "\.\/post"/);
});

test("moveRoute fixes imports of moved files from files that stay", async () => {
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]")), blog);
  assert.match(changes["app/page.tsx"]!, /from "\.\/posts\/\[slug\]\/post"/);
});

test("moveRoute points literal links at the new path, keeping values and query", async () => {
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]")), blog);
  assert.match(changes["app/page.tsx"]!, /href="\/posts\/hello\?ref=home"/);
});

test("moving into a group changes no links", async () => {
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/page.tsx", "/blog/[slug]", "/(content)/blog/[slug]")), blog);
  assert.match(changes["app/page.tsx"]!, /href="\/blog\/hello\?ref=home"/);
});

test("moveRoute throws when the route doesn't exist", async () => {
  assert.match(await errorOf(() => next().moveRoute("app/page.tsx", "/nope", "/x"), blog), /no route at \/nope/);
});

test("moveRoute throws when a destination file exists", async () => {
  const target = app({ ...blog, "app/posts/[slug]/page.tsx": "export default function P() {}" });
  assert.match(await errorOf(() => next().moveRoute("app/page.tsx", "/blog/[slug]", "/posts/[slug]"), target), /app\/posts\/\[slug\]\/page\.tsx already exists/);
});

test("moveRoute moves a pages router file named after the route", async () => {
  const target = app({ "pages/blog/[slug].tsx": "export default function P() {}" });
  const changes = await changesOf(() => commitChanges(next().moveRoute("pages/blog/[slug].tsx", "/blog/[slug]", "/posts/[slug]")), target);
  assert.deepEqual(Object.keys(changes).sort(), ["pages/blog/[slug].tsx", "pages/posts/[slug].tsx"]);
});

test("moveRoute keeps an alias import an alias", async () => {
  const target = app({
    "tsconfig.json": JSON.stringify({ compilerOptions: { baseUrl: ".", paths: { "@/*": ["./*"] } } }),
    "app/settings/form.tsx": "export function Form() {}",
    "app/settings/page.tsx": `import { Form } from "./form";\nexport default function P() { return <Form />; }`,
    "components/nav.tsx": `import { Form } from "@/app/settings/form";\nexport const Nav = Form;`,
  });
  const changes = await changesOf(() => commitChanges(next().moveRoute("app/settings/page.tsx", "/settings", "/account/settings")), target);
  assert.match(changes["components/nav.tsx"]!, /from "@\/app\/account\/settings\/form"/);
});

// ------------------------------------------------------ awaitRequestApis ---

test("awaitRequestApis awaits cookies() and makes the function async", async () => {
  const target = app({ "app/page.tsx": `import { cookies } from "next/headers";\nexport default function Page() { const c = cookies().get("a"); return c; }` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/page.tsx").root())), target);
  assert.equal(changes["app/page.tsx"], `import { cookies } from "next/headers";\nexport default async function Page() { const c = (await cookies()).get("a"); return c; }`);
});

test("awaitRequestApis awaits params reads in a page", async () => {
  const target = app({ "app/[id]/page.tsx": `export default function Page({ params }) { return params.id; }` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/[id]/page.tsx").root())), target);
  assert.equal(changes["app/[id]/page.tsx"], `export default async function Page({ params }) { return (await params).id; }`);
});

test("awaitRequestApis leaves awaited uses alone", async () => {
  const target = app({ "app/page.tsx": `import { headers } from "next/headers";\nexport default async function Page() { return (await headers()).get("x"); }` });
  assert.deepEqual(await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("app/page.tsx").root())), target), {});
});

test("awaitRequestApis throws in a client component", async () => {
  const target = app({ "app/[id]/page.tsx": `"use client";\nexport default function Page({ params }) { return params.id; }` });
  assert.match(await errorOf(() => next().awaitRequestApis(parseFile("app/[id]/page.tsx").root()), target), /client component can't be awaited/);
});

test("awaitRequestApis throws in a helper Next.js doesn't call", async () => {
  const target = app({ "app/page.tsx": `import { cookies } from "next/headers";\nfunction theme() { return cookies().get("theme"); }\nexport default function Page() { return theme(); }` });
  assert.match(await errorOf(() => next().awaitRequestApis(parseFile("app/page.tsx").root()), target), /app\/page\.tsx:2: cookies is read in a function Next\.js doesn't call itself/);
});

test("awaitRequestApis puts ; before a statement it starts with ( after a line with no semicolon", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  cookies().set("x", "y")\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  noSemicolon()\n  ;(await cookies()).set("x", "y")\n}\n`);
});

test("awaitRequestApis adds no ; after a statement that has one, or inside an expression", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  cookies().set("x", "y")\n  const b = 2\n  f(cookies().get("x"))\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  (await cookies()).set("x", "y")\n  const b = 2\n  f((await cookies()).get("x"))\n}\n`);
});

// ----------------------------------------------------- replaceNextImport ---

test("replaceNextImport moves a name to another module", async () => {
  const target = app({ "app/x.tsx": `import { useRouter } from "next/router";\nexport function X() { return useRouter(); }` });
  const changes = await changesOf(() => commitChanges(next().replaceNextImport(parseFile("app/x.tsx").root(), { module: "next/router", imported: "useRouter" }, { module: "next/navigation", imported: "useRouter" })), target);
  assert.equal(changes["app/x.tsx"], `import { useRouter } from "next/navigation";\nexport function X() { return useRouter(); }`);
});

test("replaceNextImport joins an existing import of the new module", async () => {
  const target = app({ "app/x.tsx": `import { useRouter, withRouter } from "next/router";\nimport { usePathname } from "next/navigation";\nexport function X() { useRouter(); usePathname(); }` });
  const changes = await changesOf(() => commitChanges(next().replaceNextImport(parseFile("app/x.tsx").root(), { module: "next/router", imported: "useRouter" }, { module: "next/navigation", imported: "useRouter" })), target);
  assert.equal(changes["app/x.tsx"], `import { withRouter } from "next/router";\nimport { usePathname, useRouter } from "next/navigation";\nexport function X() { useRouter(); usePathname(); }`);
});

// --------------------------------------------- setSegmentConfig, addDirective ---

test("setSegmentConfig adds the export after the imports", async () => {
  const target = app({ "app/page.tsx": `import { db } from "./db";\nexport default function Page() {}` });
  const changes = await changesOf(() => commitChanges(next().setSegmentConfig(parseFile("app/page.tsx").root(), "dynamic", `"force-dynamic"`)), target);
  assert.equal(changes["app/page.tsx"], `import { db } from "./db";\nexport const dynamic = "force-dynamic";\nexport default function Page() {}`);
});

test("setSegmentConfig replaces a value that is set", async () => {
  const target = app({ "app/page.tsx": `export const revalidate = 60;\nexport default function Page() {}` });
  const changes = await changesOf(() => commitChanges(next().setSegmentConfig(parseFile("app/page.tsx").root(), "revalidate", "3600")), target);
  assert.equal(changes["app/page.tsx"], `export const revalidate = 3600;\nexport default function Page() {}`);
});

test("addDirective puts the directive first, and only once", async () => {
  const target = app({ "app/a.tsx": `import x from "x";\nexport default function A() {}`, "app/b.tsx": `"use client";\nexport default function B() {}` });
  const changes = await changesOf(() => commitChanges(["app/a.tsx", "app/b.tsx"].flatMap((f) => next().addDirective(parseFile(f).root(), "use client"))), target);
  assert.deepEqual(changes, { "app/a.tsx": `"use client";\nimport x from "x";\nexport default function A() {}` });
});
