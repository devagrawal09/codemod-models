// Compare both hops of the target's spelling redirect. Next serves the raw URL
// as a miss, not as a redirect: compare its policy, not only the final page.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { buildNext, buildMigrated, withBuiltServer } from "./built-fixture.mjs";

const dir = mkdtempSync(join(tmpdir(), "canonical-headers-"));
const write = (file, text) => writeFileSync(join(dir, file), text);
const policy = ["strict-transport-security", "x-frame-options", "x-label", "x-folio", "x-other"];
const paths = ["/%66olio?edition=2", "/folio?edition=2", "/%6Dissing", "/missing"];
async function probe(origin) {
  const rows = [];
  for (const path of paths) {
    const response = await fetch(origin + path, { headers: { "x-edition": "green" }, redirect: "manual" });
    await response.arrayBuffer();
    const row = { path, status: response.status, location: response.headers.get("location"),
      headers: policy.map(name => response.headers.get(name)), cookies: response.headers.getSetCookie() };
    console.log(JSON.stringify(row));
    rows.push(row);
  }
  return rows;
}
try {
  mkdirSync(join(dir, "app/folio"), { recursive: true });
  write("package.json", JSON.stringify({ name: "canonical-headers", private: true,
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.4.6", react: "19.2.4", "react-dom": "19.2.4" },
    devDependencies: { typescript: "5.9.3", "@types/react": "19.2.7", "@types/react-dom": "19.2.3", "@types/node": "24.10.1" } }));
  write(".gitignore", "node_modules/\n.next/\n.output/\n");
  write("app/layout.tsx", "export default function Frame({children}: {children: React.ReactNode}) { return <html><body>{children}</body></html> }\n");
  write("app/folio/page.tsx", "export default function Folio() { return <main>Folio</main> }\n");
  write("next.config.mjs", `export default {
    async headers() { return [
      { source: '/:path*', headers: [
        { key: 'Strict-Transport-Security', value: 'max-age=86400' },
        { key: 'X-Frame-Options', value: 'DENY' },
        { key: 'Set-Cookie', value: 'edition=1; Path=/' },
      ] },
      { source: '/:path*', has: [{ type: 'header', key: 'x-edition', value: 'green' }], headers: [{ key: 'X-Label', value: 'green-only' }] },
      { source: '/folio', headers: [{ key: 'X-Folio', value: 'exact' }] },
      { source: '/other', headers: [{ key: 'X-Other', value: 'unrelated' }] },
    ] },
  };`);
  buildNext(dir);
  const next = await withBuiltServer(dir, { framework: "next", ready: "/folio" }, probe);
  rmSync(join(dir, ".next"), { recursive: true, force: true });
  buildMigrated(dir);
  const start = await withBuiltServer(dir, { framework: "start", ready: "/folio" }, probe);
  assert.deepEqual(next.map(row => row.status), [404, 200, 404, 404]);
  assert.deepEqual(start.map(row => row.status), [308, 200, 308, 404]);
  for (const [i, row] of next.entries()) {
    assert.deepEqual(row.headers, ["max-age=86400", "DENY", "green-only", i === 1 ? "exact" : null, null]);
    assert.deepEqual(row.cookies, ["edition=1; Path=/"]);
    assert.deepEqual(start[i].headers, row.headers, row.path);
    assert.deepEqual(start[i].cookies, row.cookies, row.path);
    assert.equal(start[i].location, i % 2 === 0 ? paths[i + 1] : null);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
