import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
// @ts-expect-error: a plain .mjs module without types
import { migrateFixture, run } from "./tools/built-fixture.mjs";
import { LAYOUT, PAGE, manifest } from "./harness.ts";

test("an existing CommonJS ts-jest transform collects migrated cache and instrumentation tests", {
  skip: process.env.NEXT_TO_START_HTTP ? false : "installs real Next and Start dependencies: set NEXT_TO_START_HTTP=1",
  timeout: 900_000,
}, () => {
  const root = mkdtempSync(join(tmpdir(), "plain-ts-jest-"));
  try {
    const pkg = JSON.parse(manifest());
    pkg.scripts = { test: "jest --runInBand" };
    pkg.devDependencies = {
      typescript: "5.9.3", jest: "30.3.0", "ts-jest": "29.4.6", "jest-environment-jsdom": "30.3.0",
      "@types/jest": "^30.0.0", "@types/react": "^19.2.0", "@types/node": "^22.0.0",
      // Jest's Babel stack is 7.x; don't let npm pick the unrelated Babel 8
      // best match for Vite React's optional 7-or-8 transform-runtime peer.
      "@babel/plugin-transform-runtime": "^7.29.0",
    };
    const files = {
      "package.json": JSON.stringify(pkg),
      ".gitignore": ".next\n.output\nnode_modules\n",
      "jest.config.js": `const config = {
  preset: "ts-jest",
  testEnvironment: "jsdom",
  roots: ["<rootDir>/__tests__"],
  moduleNameMapper: { "^.+\\\\.png$": "<rootDir>/asset.cjs", "^@/(.*)$": "<rootDir>/src/$1" },
  transformIgnorePatterns: ["/node_modules/", "/skip-vendor/"],
  transform: { "^.+\\\\.[jt]sx?$": ["ts-jest", { tsconfig: "tsconfig.test.json" }] },
};\nexport default config;\n`,
      "tsconfig.json": JSON.stringify({ compilerOptions: { target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, esModuleInterop: true, paths: { "@/*": ["./src/*"] } } }),
      "tsconfig.test.json": JSON.stringify({ extends: "./tsconfig.json", compilerOptions: { allowJs: true, types: ["jest", "node"] } }),
      "src/app/layout.tsx": LAYOUT,
      "src/app/page.tsx": PAGE,
      "src/badge.png": "owned by the test mapper, never decoded",
      "asset.cjs": `module.exports = { width: 37, src: "from-authored-mapper" };`,
      "src/badge.ts": `import badge from './badge.png'; export const icon = badge;`,
      "next-env.d.ts": `/// <reference types="next/image-types/global" />`,
      "__tests__/asset.test.ts": `import { icon } from "@/badge";
import badge from "../src/badge.png";
test("the existing mapper owns imports from tests and application code", () => {
  expect(icon).toEqual({ width: 37, src: "from-authored-mapper" });
  expect(badge).toBe(icon);
});`,
      "src/controller.ts": `import { NextRequest, NextResponse } from "next/server";\nimport { revalidatePath } from "next/cache";\nexport const invalidate = revalidatePath;\nexport function getDirectory(request: NextRequest) { const dir = request.nextUrl.searchParams.get("path"); return NextResponse.json({ dir }, { status: dir ? 200 : 400 }); }`,
      "src/instrumentation.ts": `export async function register() { return "registered"; }`,
      "src/owned.js": `export const appMarker = "app-module";`,
      "__tests__/controller.test.ts": `/** @jest-environment node */
import { NextRequest } from "next/server";
import { getDirectory, invalidate } from "@/controller";
import { appMarker } from "@/owned";
test("cache helper and NextRequest load in the same controller", async () => {
  expect(appMarker).toBe("app-module");
  expect(typeof invalidate).toBe("function");
  const missing = getDirectory(new NextRequest("http://fixture.test/files"));
  expect(missing.status).toBe(400);
  const found = getDirectory(new NextRequest("http://fixture.test/files?path=/docs"));
  expect(found.status).toBe(200);
  expect(await found.json()).toEqual({ dir: "/docs" });
});`,
      "__tests__/instrumentation.test.ts": `/** @jest-environment node */
import { register } from "@/instrumentation";
test("instrumentation module loads", async () => expect(await register()).toBe("registered"));`,
    };
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    console.error("plain Jest: Next");
    run(root, "npm", ["test"]);
    migrateFixture(root);
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    console.error("plain Jest: Start");
    run(root, "npm", ["test"]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
