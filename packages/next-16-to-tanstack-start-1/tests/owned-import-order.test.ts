import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "./harness.ts";

const pkg = fileURLToPath(new URL("..", import.meta.url));
const path = "src/widget.ts";
const rule = (groups: unknown, spacing = "always") => ["error", {
  groups, alphabetize: { order: "desc", caseInsensitive: true }, "newlines-between": spacing,
  pathGroups: [{ pattern: "components/**", group: "internal" }],
}];
const groups = ["builtin", "external", "internal", ["sibling", "parent"], "index", "type"];
const config = (options: unknown, tail = "") => `const config = [...preset, {
  files: ["**/*.{js,jsx,ts,tsx}"], ignores: ["**/dist/**"],
  settings: { "import/resolver": { node: { paths: ["src"], extensions: [".ts", ".tsx", ".js", ".jsx"] } } },
  rules: { "import/order": ${JSON.stringify(options)} },
}${tail}]; export default config;`;
const active = config(rule(groups));
type Case = {
  text: string;
  config?: string;
  file?: string;
  files?: Record<string, string>;
  owned?: string[];
};

async function place(cases: Case[]) {
  const scratch = join(pkg, "../../.scratch");
  mkdirSync(scratch, { mode: 0o700, recursive: true });
  const dir = mkdtempSync(join(scratch, "owned-import-order-"));
  try {
    const workflow = join(dir, "workflow.ts");
    writeFileSync(join(dir, "codemod.yaml"), [
      'schema_version: "1.0"', "name: owned-import-order-test", "version: 0.0.0", 'engine: "2.2"', "workflow: workflow.ts",
    ].join("\n"));
    writeFileSync(workflow, `
import { step } from "codemod/workflow";
import { placeOwnedImports, routeImportStyle } from "../../packages/next-16-to-tanstack-start-1/migration/route-imports.ts";
import { utf8Length } from "../../packages/next-16-to-tanstack-start-1/migration/shared.ts";
export default async function main() {
  return step("place", () => ${JSON.stringify(cases.map(({ file, owned, text }, index) => ({
    dir: `case-${index}`, file: file ?? path, owned, text,
  })))}.map(({ dir, file, owned, text }) => {
    const at = dir + "/" + file;
    const style = routeImportStyle({ dir, manifest: dir + "/package.json" })(at);
    return placeOwnedImports(at, text, style, {
      owned: owned && new Set(owned.map(statement => utf8Length(text.slice(0, text.indexOf(statement))))),
    });
  }));
}`);
    const target = Object.assign({}, ...cases.map(({ text, config, file, files }, index) =>
      Object.fromEntries(Object.entries({
        "package.json": '{"name":"app"}',
        ...files,
        ...(config === undefined ? {} : { "eslint.config.mjs": config }),
        [file ?? path]: text,
      }).map(([name, content]) => [`case-${index}/${name}`, content]))));
    const result = await runWorkflow(workflow, { target, host: "quickjs" });
    assert.equal(result.status, "succeeded", result.steps.at(-1)?.error ?? result.error);
    return result.steps.at(-1)?.result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

test("requires an applicable literal rule and never falls back from unknown config", async () => {
  const text = 'import type { T } from "./types";\nimport { P } from "node:path";\n';
  const placed = 'import { P } from "node:path";\n\nimport type { T } from "./types";\n';
  assert.deepEqual(await place([
    { text, config: active },
    { text },
    { text, config: active, file: "dist/widget.ts" },
    { text, config: config(rule([...groups, "unrecognized"])) },
    { text, config: config(rule(groups), ", ...opaque") },
    { text, config: config("off") },
    { text, config: active, files: { "eslint.config.js": active } },
    { text, files: { "eslint.config.mjs/not-a-config": "" } },
    { text, config: active.replace("...preset", '{ settings: { "import/internal-regex": "^react$" } }') },
  ]), [placed, text, text, text, text, text, text, text, text]);
});

test("adds and removes blanks only beside owned edges, with merged rank and CRLF", async () => {
  const text = [
    '"use client";', '// café 🌵', 'import path from "node:path";', '', 'import a from "../a";',
    '', 'import z from "./z";', 'import type { T } from "./types";', 'export { a, z, path };', "",
  ].join("\r\n");
  const owned = ['import a from "../a";', 'import type { T } from "./types";'];
  const merged = config(rule([["builtin", "parent", "sibling"], "type"]));
  assert.deepEqual(await place([
    { text, config: merged, owned },
    { text, config: merged, owned: [owned[1]!] },
    { text, config: config(rule(groups, "never")), owned: [owned[0]!] },
    { text, config: merged, owned: [] },
  ]), [
    text.replace('node:path";\r\n\r\n', 'node:path";\r\n').replace('../a";\r\n\r\n', '../a";\r\n').replace('./z";\r\n', './z";\r\n\r\n'),
    text.replace('./z";\r\n', './z";\r\n\r\n'),
    text.replace('node:path";\r\n\r\n', 'node:path";\r\n').replace('../a";\r\n\r\n', '../a";\r\n'),
    text,
  ]);
});

test("sorts explicit owned types but preserves app value order, including inline type bindings", async () => {
  const first = 'import { type Z } from "./z";';
  const second = 'import Y from "./y";';
  const a = 'import type {\n  Apple,\n} from "./Apple";';
  const b = 'import type * as Zebra from "./zebra";';
  const text = [a, first, b, second, ""].join("\n");
  assert.deepEqual(await place([
    { text, config: active, owned: [a, b] },
    { text, config: active, owned: [first, second] },
  ]), [
    [first, second, "", b, a, ""].join("\n"),
    [a, "", first, "", b, "", second, ""].join("\n"),
  ]);
});

test("cleans the old boundary when an owned type leaves it", async () => {
  const a = 'import A from "./a";';
  const b = 'import B from "./b";';
  const type = 'import type { T } from "./types";';
  const text = [a, "", type, "", b, ""].join("\n");
  assert.deepEqual(await place([{ text, config: active, owned: [type] }]), [
    [a, b, "", type, ""].join("\n"),
  ]);
});

test("keeps directives and comment, bare and stylesheet boundaries intact", async () => {
  const type = 'import type { T } from "./types";';
  const effect = 'import "./effect";';
  const stylesheet = 'import sheet from "./sheet.css?url";';
  const commented = 'import Side from "./comment"; // sticky';
  const leading = '// @ts-expect-error intentionally attached\nimport Fixed from "./fixed";';
  const original = 'import App from "./original";';
  const runtime = 'import Support from "./support";';
  const external = 'import P from "pkg";';
  const text = [
    '"use server";', type, effect, stylesheet, commented, leading, runtime, original, "", external, "",
  ].join("\n");
  assert.deepEqual(await place([
    { text, config: active },
    { text: [runtime, "/* sticky */", external, ""].join("\n"), config: active },
  ]), [text, [runtime, "/* sticky */", external, ""].join("\n")]);
});
