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
