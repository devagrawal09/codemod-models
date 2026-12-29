import test from "node:test";
import assert from "node:assert/strict";
import { manifest, runFixture } from "./harness.ts";

const layout = (lang: string) => `export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="${lang}"><body className="doc-${lang}"><main>{children}</main></body></html>;
}`;
const fixture = {
  "package.json": manifest(),
  "app/(home)/layout.tsx": layout("en"),
  "app/(home)/page.tsx": `import Link from "next/link";
export default function Home() { return <Link href="/store/highlight?q=1#detail">Shop</Link>; }`,
  "app/(store)/store/[item]/layout.tsx": layout("fr"),
  "app/(store)/store/[item]/page.tsx": `import Link from "next/link";
export default function Page() { return <Link href="/">Home</Link>; }`,
};

test("the emitted manifest is linked above nested and multiple document layouts", async () => {
  const home = Object.fromEntries(Object.entries(fixture).filter(([file]) => !file.includes("(store)")));
  for (const app of [home, fixture]) {
    const run = await runFixture({ ...app, "app/manifest.webmanifest": '{"name":"Gallery"}' });
    assert.equal(run.status, "succeeded", run.error);
    assert.match(run.changes["src/routes/__root.tsx"] ?? "", /fileManifest\(undefined, "\/manifest\.webmanifest"\)/);
  }
  const unknown = await runFixture({ ...fixture, "app/manifest.ts": "export default function manifest() { return { name: process.env.NAME }; }" });
  assert.equal(unknown.status, "failed");
  assert.match(unknown.error ?? "", /manifest.*document/);
  assert.deepEqual(unknown.changes, {});
});

test("multiple literal App Router documents are dispatched by matched page id and keep Link document reloads", async () => {
  const run = await runFixture(fixture);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error);
  const out = run.changes;
  assert.match(out["src/routes/__root.tsx"] ?? "", /documentForMatch\(match.routeId\)/);
  assert.match(out["src/routes/__root.tsx"] ?? "", /<html lang="en">.*<body className="doc-en">/);
  assert.match(out["src/routes/__root.tsx"] ?? "", /<html lang="fr">.*<body className="doc-fr">/);
  assert.match(out["src/routes/__root.tsx"] ?? "", /default: return <html>/);
  assert.match(out["app/(home)/layout.tsx"] ?? "", /<main>\{children\}<\/main>/);
  assert.doesNotMatch(out["app/(home)/layout.tsx"] ?? "", /<html/);
  assert.match(out["src/start/document-ownership.ts"] ?? "", /\["store",null\]/);
  assert.match(out["src/start/next/link.tsx"] ?? "", /destinationDocument !== documentForPath/);
  assert.match(out["app/(home)/page.tsx"] ?? "", /src\/start\/next\/link/);
});

test("multiple documents refuse unproved request policy, URL collision, dependency or Link before writing", async () => {
  const rejected = [
    [{ "proxy.ts": 'export function proxy(_request: Request) { return new Response(null, { status: 401 }); }' }, /request policy/],
    [{ "app/(other)/layout.tsx": layout("de"), "app/(other)/store/featured/page.tsx": 'export default function Page() { return <p>Duplicate owner</p>; }' }, /overlaps/],
    [{ "app/(home)/layout.tsx": `import "./global.css";\n${layout("en")}`, "app/(home)/global.css": "p { color: red; }" }, /without a document-safe proof/],
    [{ "app/(home)/page.tsx": `import Link from "next/link"; export default function Page() { const path = "/"; return <Link href={path}>Home</Link>; }` }, /without a document-safe proof/],
    [{ "app/(home)/layout.tsx": `export default function Layout({ children }) { if (!children) return null; return <html lang="en"><body>{children}</body></html>; }` }, /not an unconditional literal/],
    [{ "app/(store)/store/[item]/layout.tsx": `export default async function Layout({ children, params }) {
      const { item } = await params;
      return <html lang={item}><body>{children}</body></html>;
    }` }, /not an unconditional literal/],
    [{ "app/(store)/store/[item]/layout.tsx": `import { redirect } from "next/navigation";
    export default async function Layout({ children }) {
      if (!(await getSession())) redirect("/sign-in");
      return <html lang="fr"><body>{children}</body></html>;
    }` }, /not an unconditional literal/],
    [{ "app/page.tsx": 'export default function Page() { return null; }' }, /does not have a proven document/],
  ] as const;
  for (const [extra, message] of rejected) {
    const run = await runFixture({ ...fixture, ...extra });
    assert.notEqual(run.status, "succeeded");
    assert.match(run.steps.find(step => step.error)?.error ?? run.error ?? "", message);
    assert.deepEqual(Object.keys(run.changes), []);
  }
});
