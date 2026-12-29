import assert from "node:assert/strict";
import { test } from "node:test";
import { LAYOUT, manifest } from "./harness.ts";

const ui = { name: "@fixture/ui", version: "1.0.0", exports: {
  "./*": ["./src/*.ts", "./src/*.tsx"],
  "./blocked": null,
} };
const app = {
  "package.json": manifest({ workspaces: ["packages/*"], dependencies: { ...JSON.parse(manifest()).dependencies, "@fixture/shell": "*" } }),
  "app/layout.tsx": LAYOUT,
  "app/page.tsx": `import { PageShell } from "@fixture/shell";
export default function Page() { return <PageShell />; }`,
  "packages/shell/package.json": JSON.stringify({ name: "@fixture/shell", version: "1.0.0", exports: "./src/index.tsx", dependencies: { "@fixture/ui": "*" } }),
  "packages/shell/src/index.tsx": `import { Label } from "@fixture/ui/label";
export function PageShell() { return <Label />; }`,
  "packages/ui/package.json": JSON.stringify(ui),
  "packages/ui/src/label.tsx": `export function Label() { return <h1>workspace TSX fallback</h1>; }`,
  "packages/ui/src/label.ts": `export { Label } from "./label-component";`,
  "packages/ui/src/label-component.tsx": `export function Label() { return <h1>preferred workspace TS target</h1>; }`,
};
// @ts-expect-error Plain production fixture helper.
import { request, run, withBuiltServer } from "./tools/built-fixture.mjs";
// @ts-expect-error Plain offline fixture helper.
import { migrateWithOptionalOfflineModules, useInstalledModules } from "./tools/offline-paired-fixture.mjs";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";

test("transitive workspace wildcard array is rendered by Next and built Start", {
  skip: !process.env.NEXT_TO_START_HTTP, timeout: 900_000,
}, async () => {
  const scratch = mkdtempSync(join(tmpdir(), "next-exports-array-"));
  const fixture = (side: "next" | "start") => {
    const dir = join(scratch, side);
    for (const [path, source] of Object.entries(app)) {
      mkdirSync(dirname(join(dir, path)), { recursive: true });
      writeFileSync(join(dir, path), source);
    }
    const installed = useInstalledModules(dir, side);
    if (installed) {
      mkdirSync(join(dir, "node_modules", "@fixture"), { recursive: true });
      symlinkSync(join(dir, "packages", "shell"), join(dir, "node_modules", "@fixture", "shell"));
      const nested = join(dir, "packages", "shell", "node_modules", "@fixture");
      mkdirSync(nested, { recursive: true });
      symlinkSync(join(dir, "packages", "ui"), join(nested, "ui"));
    }
    return { dir, installed };
  };
  const check = async (origin: string) => {
    const r = await request(origin, "/");
    assert.equal(r.status, 200, r.body.slice(0, 500));
    assert.match(r.body, /<h1>preferred workspace TS target<\/h1>/);
  };
  try {
    const original = fixture("next");
    if (!original.installed) run(original.dir, "npm", ["install", "--no-audit", "--no-fund"]);
    run(original.dir, process.execPath, ["node_modules/next/dist/bin/next", "build"]);
    await withBuiltServer(original.dir, { framework: "next" }, check);

    const migrated = fixture("start");
    migrateWithOptionalOfflineModules(migrated.dir, migrated.installed);
    if (!migrated.installed) run(migrated.dir, "npm", ["install", "--no-audit", "--no-fund"]);
    run(migrated.dir, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    await withBuiltServer(migrated.dir, { framework: "start" }, check);
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
