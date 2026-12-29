import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { after, before, test } from "node:test";
import { fixtureApp, manifest, runFixture } from "./harness.ts";

const runtime = process.env.NEXT_TO_START_VITEST === "1";
const runtimeTest = { skip: !runtime && "installs Vitest in a temp folder: set NEXT_TO_START_VITEST=1" };
const testManifest = manifest({ devDependencies: { vitest: "4.1.9" }, scripts: { test: "vitest run" } });
let vendor: string;

if (runtime) {
  before(() => {
    vendor = mkdtempSync(join(tmpdir(), "next-start-vitest-deps-"));
    writeFileSync(join(vendor, "package.json"), JSON.stringify({
      private: true, devDependencies: { vitest: "4.1.9", vite: "8.4.1" },
    }));
    const install = spawnSync("npm", ["install", "--no-audit", "--no-fund"], {
      cwd: vendor, encoding: "utf8", timeout: 90_000,
    });
    assert.equal(install.status, 0, `${install.error ?? ""}\n${install.stdout}\n${install.stderr}`);
  });
  after(() => {
    if (vendor) rmSync(vendor, { recursive: true, force: true });
  });
}

function runVitest(files: Record<string, string | null>, label: string) {
  const root = mkdtempSync(join(tmpdir(), "next-start-vitest-"));
  const vitest = join(vendor, "node_modules", "vitest");
  try {
    mkdirSync(join(root, "node_modules"));
    symlinkSync(vitest, join(root, "node_modules", "vitest"), "junction");
    for (const [path, text] of Object.entries(files)) {
      if (text === null) continue;
      const target = join(root, path);
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, text);
    }
    const run = spawnSync(process.execPath, [join(vitest, "vitest.mjs"), "run", "--maxWorkers=1"], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, CI: "true", NO_COLOR: "1" },
      timeout: 30_000,
    });
    assert.equal(run.status, 0, `${label}: ${run.error ?? ""}\n${run.stdout}\n${run.stderr}`);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}

test("Vitest image mocks receive the stock import spelling in both app and test modules", runtimeTest, async () => {
  const config = `import { defineConfig } from "vitest/config";
import { fileURLToPath } from "node:url";

const imageMock = {
  name: "fixture-image-mock",
  enforce: "pre" as const,
  resolveId(id: string) {
    if (id.endsWith(".png")) return "\\0fixture:image";
    if (id === "./badge.png?width=48") return "\\0fixture:width";
    if (id === "./badge.png?next-static-image&user=1") return "\\0fixture:query";
    if (id === "./badge.png?user=1?next-static-image") return "\\0fixture:quoted-query";
    if (id === "./notes.txt?next-static-image") return "\\0fixture:text";
  },
  load(id: string) {
    if (id === "\\0fixture:image") return "export default { width: 17 };";
    if (id === "\\0fixture:width") return "export default { width: 48 };";
    if (id === "\\0fixture:query") return "export default { width: 49 };";
    if (id === "\\0fixture:quoted-query") return "export default { width: 50 };";
    if (id === "\\0fixture:text") return "export default 'text control';";
  },
};

// Keep the authored plugins, resolver options and test options.
export default defineConfig({
  plugins: [imageMock],
  resolve: {
    alias: { "@media/badge.png": fileURLToPath(new URL("./app/alias-mock.ts", import.meta.url)) },
  },
  test: { include: ["app/*.test.ts"] },
});
`;
  const before = fixtureApp({
    "package.json": testManifest,
    "vitest.config.ts": config,
    "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "@media/*": ["./app/*"] } } }),
    "app/badge.png": "fixture image bytes",
    "app/notes.txt": "fixture bytes",
    "app/alias-mock.ts": "export default { width: 31 };",
    "app/image.ts": `import badge from "./badge.png"; export const width = badge.width;`,
    "app/image.test.ts": `import { expect, test } from "vitest";
import badge from "./badge.png";
import queried from "./badge.png?width=48";
import markerQuery from "./badge.png?next-static-image&user=1";
import quotedQuery from "./badge.png?user=1?next-static-image";
import nonImage from "./notes.txt?next-static-image";
import { width } from "./image";

test("uses authored image mocks", async () => {
  expect(width).toBe(17);
  expect(badge.width).toBe(17);
  expect((await import("./badge.png")).default.width).toBe(17);
  expect(queried.width).toBe(48);
  expect(markerQuery.width).toBe(49);
  expect(quotedQuery.width).toBe(50);
  expect(nonImage).toBe("text control");
});
`,
    "app/alias.test.ts": `import { expect, test } from "vitest";
import viaAlias from "@media/badge.png";
test("keeps the authored alias above the extension mock", () => {
  expect(viaAlias.width).toBe(31);
});
`,
  });
  runVitest(before, "stock Vitest");
  const migrated = await runFixture(before);
  assert.equal(migrated.status, "succeeded", migrated.error);
  assert.match(migrated.changes["app/image.ts"]!, /badge\.png\?next-static-image/);
  assert.match(migrated.changes["app/alias.test.ts"]!, /@media\/badge\.png\?next-static-image/);
  assert.match(migrated.changes["vite.config.ts"]!, /staticImages\(\)/);
  runVitest({ ...before, ...migrated.changes }, "migrated Vitest");
  const marker = JSON.parse(migrated.changes["src/start/migration.json"]!);
  assert.ok(marker.changed.includes("vitest.config.ts"));
  assert.ok(!marker.created.includes("vitest.config.ts"));
  assert.match(migrated.changes["vitest.config.ts"]!, /\/\/ Keep the authored plugins, resolver options and test options\./);
});

test("configless Vitest still gets Vite's original URL when no mock claims an image", runtimeTest, async () => {
  const before = fixtureApp({
    "package.json": testManifest,
    "app/badge.png": "fixture image bytes",
    "app/image.test.ts": `import { expect, test } from "vitest";
import badge from "./badge.png";
import raw from "./badge.png?raw";
test("keeps Vite assets without adding a Next image mock", () => {
  expect(badge).toBe("/app/badge.png");
  expect(raw).toBe("fixture image bytes");
});
`,
  });
  runVitest(before, "stock configless Vitest");
  const migrated = await runFixture(before);
  assert.equal(migrated.status, "succeeded", migrated.error);
  assert.match(migrated.changes["app/image.test.ts"]!, /badge\.png\?next-static-image/);
  runVitest({ ...before, ...migrated.changes }, "migrated configless Vitest");
  const marker = JSON.parse(migrated.changes["src/start/migration.json"]!);
  assert.ok(marker.created.includes("vitest.config.mts"));
});
