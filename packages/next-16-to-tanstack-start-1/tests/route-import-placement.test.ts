import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { Linter } from "eslint-import-test";
import imports from "eslint-plugin-import";
import parser from "@typescript-eslint/parser";
import ts from "typescript";
import { fixtureApp, migrate, MIGRATION_ONLY, PAGE, runFixture } from "./harness.ts";

const page = "src/routes/index.tsx";
const policy = (order: string) => ({
  groups: ["builtin", "external", "internal", ["parent", "sibling"], "index", "type"],
  "newlines-between": "always",
  alphabetize: { order, caseInsensitive: true },
  pathGroups: [{ pattern: "widgets/**", group: "internal" }],
});

test("type imports follow the external group without a distinct type group, unless placement is disabled", async () => {
  const rule = ["error", { ...policy("asc"), groups: ["external", ["parent", "sibling"]] }];
  const files = {
    "app/nested/layout.tsx": "export default function Layout({ children }) { return <main>{children}</main>; }",
    "app/nested/page.tsx": PAGE,
    "eslint.config.mjs": config(rule),
  };
  const file = "src/routes/nested/route.tsx";
  const active = await migrate(files);
  const source = active[file]!;
  assert.ok(source.indexOf('from "@tanstack/react-start/rsc"') < source.indexOf('from "react"'));
  assert.ok(source.indexOf('from "react"') < source.indexOf('from "../'));
  const disabled = await runFixture(fixtureApp(files), { params: { ...MIGRATION_ONLY, sortImports: false } });
  assert.equal(disabled.status, "succeeded");
  assert.match(disabled.changes![file] as string, /^import type \{ ReactNode \} from "react";/);
});
const config = (rule: unknown, last = "") => `import { configs as presets } from "another-config";
const settings = [...presets.recommended, {
  files: ["**/*.{js,jsx,ts,tsx}"], ignores: ["**/dist/**"],
  rules: { "import/order": ${JSON.stringify(rule)} }
}${last}];
export default settings;`;

// Execute the generated import block. A type-only declaration must not load a
// module and every app/support initializer must still run in the same order.
function loaded(source: string) {
  const block = source.match(/^import .*;$/gm)!.join("\n");
  const js = ts.transpileModule(block, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, verbatimModuleSyntax: true },
  }).outputText;
  const seen: string[] = [];
  runInNewContext(js, { exports: {}, require(id: string) { seen.push(id); return {}; } });
  return seen;
}

test("write imports to explicit groups without moving app or unproved support modules", async () => {
  const app = {
    "app/page.tsx": PAGE,
    "app/loading.tsx": PAGE,
    "app/error.tsx": `"use client";\n${PAGE}`,
    "app/layout.tsx": `import "./startup"; import "./base.css";
      export default function Layout({children}) { return <html><body>{children}</body></html>; }`,
    "app/base.css": "body { color: navy; }",
    "app/startup.ts": "console.log('startup');",
  };
  const original = await migrate(app);
  const nonLibrary = (text: string) => loaded(text).filter(id => id.startsWith("."));
  const expected = nonLibrary(original[page]);
  assert.ok(expected.some(id => id.endsWith("/page")) && expected.some(id => id.endsWith("/loading")));
  for (const direction of ["asc", "desc"]) {
    const rule = ["error", policy(direction)];
    const out = await migrate({ ...app, "eslint.config.mjs": config(rule) });
    assert.deepEqual(nonLibrary(out[page]), expected);
    for (const file of ["app/layout.tsx", "src/router.tsx"])
      assert.equal(out[file], original[file], file);
    const root = "src/routes/__root.tsx";
    assert.deepEqual(loaded(out[root]!), loaded(original[root]!));
    const diagnostics = new Linter().verify(out[page], [{
      files: ["**/*.tsx"], languageOptions: { parser }, plugins: { import: imports },
      rules: { "import/order": rule },
    }], { filename: page });
    // Relative-to-relative rank errors are deliberately not a license to
    // change initialization order.
    assert.deepEqual(diagnostics.filter(d => !/^`\.\.?\//.test(d.message) || !/of `\.\.?\//.test(d.message)), []);
  }
  for (const hint of [config("off"), config(["error", policy("desc")], ", ...opaque")]) {
    const out = await migrate({ ...app, "eslint.config.mjs": hint });
    assert.equal(out[page], original[page]);
  }
});

test("separate generated RPC groups without touching action initialization", async () => {
  const app = {
    "app/page.tsx": PAGE,
    "app/actions.ts": `'use server';\nimport './startup';\nexport async function save() { return 3; }`,
    "app/startup.ts": "console.log('start');",
  };
  const original = await migrate(app);
  const out = await migrate({ ...app, "eslint.config.mjs": config(["error", policy("desc")]) });
  const facade = out["app/actions.ts"]!;
  assert.match(facade, /react-start";\n\nimport .*actions";\n\nimport type \* as implementation/);
  assert.equal(facade.replaceAll(";\n\nimport", ";\nimport"), original["app/actions.ts"]);
  const impl = "app/actions.next-action-implementation.server.ts";
  assert.ok(out[impl]?.includes("import './startup'"));
  assert.equal(out[impl], original[impl]);
});

test("separators touch only the rewritten import and owned template boundaries", async () => {
  const input = `"use client";\nimport { useState } from "react";\nimport Image from "next/image";\nimport { start } from "runtime";\nimport "./effects";\nimport "./base.css";\n// @ts-expect-error keep attached\nimport { a } from "missing";\nimport { b } from "./local";\nexport { useState, start, Image, a, b };`;
  const app = { "app/widget.tsx": input, "app/page.tsx": PAGE };
  const plain = await migrate(app);
  const out = await migrate({ ...app, "eslint.config.mjs": config(["error", policy("desc")]) });
  assert.equal(out["app/widget.tsx"], plain["app/widget.tsx"]!.replace('from "react";\n', 'from "react";\n\n').replace('/next/image";\n', '/next/image";\n\n'));
  const support = "src/start/next/headers.ts";
  assert.equal(out[support], plain[support]!.replace('/server";\n', '/server";\n\n'));
});

test("merged builtin and relative groups require no template separator", async () => {
  const rule = ["error", { groups: ["external", ["builtin", "parent", "sibling"]],
    "newlines-between": "always", alphabetize: { order: "asc" } }];
  const out = await migrate({ "app/page.tsx": PAGE, "eslint.config.mjs": config(rule) });
  assert.match(out["src/start/load-env.ts"]!, /from "node:url";\nimport \{ loadEnvFiles \}/);
});
