import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
// @ts-expect-error: a plain .mjs module without types
import { buildNext, migrateFixture, request, run, withBuiltServer } from "./tools/built-fixture.mjs";
import { LAYOUT, PAGE, manifest } from "./harness.ts";

test("split tsconfig paths resolve in a proxy import on Next and built Start", {
  skip: process.env.NEXT_TO_START_HTTP ? false : "builds real servers: set NEXT_TO_START_HTTP=1",
  timeout: 900_000,
}, async () => {
  const root = mkdtempSync(join(tmpdir(), "split-tsconfig-"));
  try {
    const pkg = JSON.parse(manifest());
    pkg.devDependencies = { "@fixture/tsconfig": "file:./configs/package", typescript: "5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" };
    const files = {
      "package.json": JSON.stringify(pkg),
      ".gitignore": ".next\n.output\nnode_modules\n",
      "tsconfig.json": JSON.stringify({ extends: ["./configs/base", "@fixture/tsconfig"], include: ["**/*.ts", "**/*.tsx"], exclude: ["node_modules"] }),
      "configs/base.json": JSON.stringify({ compilerOptions: { baseUrl: "../src", target: "ES2022", module: "ESNext", moduleResolution: "bundler", jsx: "react-jsx", strict: true, skipLibCheck: true, noEmit: true, paths: { "discarded/*": ["./discarded/*"] } } }),
      "configs/package/package.json": JSON.stringify({ name: "@fixture/tsconfig", version: "1.0.0" }),
      "configs/package/tsconfig.json": JSON.stringify({ extends: "./paths.json" }),
      "configs/package/paths.json": JSON.stringify({ compilerOptions: { paths: { "@/*": ["./*"] } } }),
      "src/app/layout.tsx": LAYOUT,
      "src/app/page.tsx": PAGE,
      "src/value.ts": `export const value = "from-inherited-path";`,
      "src/proxy.ts": `import { NextResponse } from "next/server";\nimport { value } from "@/value";\nexport function proxy() { const response = NextResponse.next(); response.headers.set("x-from-path", value); return response; }`,
    };
    for (const [path, content] of Object.entries(files)) {
      mkdirSync(dirname(join(root, path)), { recursive: true });
      writeFileSync(join(root, path), content);
    }
    const measure = async (origin: string) => {
      const reply = await request(origin, "/");
      return [reply.status, reply.headers["x-from-path"]];
    };
    buildNext(root);
    const next = await withBuiltServer(root, { framework: "next" }, measure);
    rmSync(join(root, ".next"), { recursive: true, force: true });
    // Next may rewrite compiler options during build; migrate the same original
    // split configuration the baseline started from.
    writeFileSync(join(root, "tsconfig.json"), files["tsconfig.json"]);
    migrateFixture(root);
    const options = JSON.parse(readFileSync(join(root, "tsconfig.json"), "utf8")).compilerOptions;
    assert.deepEqual(options.paths?.["@/*"], ["./*"]);
    assert.equal(options.paths["discarded/*"], undefined);
    assert.deepEqual(options.paths["next/server"], ["./start/next/server.ts"]);
    run(root, "npm", ["install", "--no-audit", "--no-fund"]);
    run(root, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
    const start = await withBuiltServer(root, { framework: "start" }, measure);
    console.error("split paths Next / Start:", JSON.stringify([next, start]));
    assert.deepEqual(next, [200, "from-inherited-path"]);
    assert.deepEqual(start, next);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
