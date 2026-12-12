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

test("awaitRequestApis adds no ; after a statement that has one, or inside an expression", async () => {
  const target = app({ "lib/save.ts": `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  cookies().set("x", "y")\n  const b = 2\n  f(cookies().get("x"))\n}\n` });
  const changes = await changesOf(() => commitChanges(next().awaitRequestApis(parseFile("lib/save.ts").root())), target);
  assert.equal(changes["lib/save.ts"], `import { cookies } from "next/headers";\nexport async function save() {\n  const a = 1;\n  (await cookies()).set("x", "y")\n  const b = 2\n  f((await cookies()).get("x"))\n}\n`);
});
