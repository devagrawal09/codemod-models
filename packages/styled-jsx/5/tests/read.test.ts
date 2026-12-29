// The model against styled-jsx's own compiler (styled-jsx/babel): for each snippet, whether the file is changed
// and whether the element beside a block gets a scoping class.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { test } from "node:test";

import { runCallback } from "codemod/testing";

import type { StyledJsxFile } from "../src/index.ts";

const require = createRequire(import.meta.url);
const { transformSync } = require("@babel/core") as { transformSync(code: string, options: object): { code: string } };
const dir = fileURLToPath(new URL("./.callbacks/", import.meta.url));
const model = fileURLToPath(new URL("../src/index.ts", import.meta.url));

const babel = (code: string, plugins: string[]) =>
  transformSync(code, { babelrc: false, configFile: false, filename: "/app/page.tsx", plugins, parserOpts: { plugins: ["jsx", "typescript"] } }).code;
const compile = (code: string) => babel(code, [require.resolve("styled-jsx/babel")]);
const reprint = (code: string) => babel(code, []);

async function read(code: string): Promise<StyledJsxFile> {
  const source = `
import { parse } from "codemod/ast-grep";
import { readStyledJsx } from ${JSON.stringify(model)};
export default (file) => readStyledJsx(parse(file).root());
`;
  mkdirSync(dir, { recursive: true });
  const path = `${dir}${createHash("sha1").update(source).digest("hex").slice(0, 12)}.ts`;
  writeFileSync(path, source);
  const run = await runCallback(path, { target: { "page.tsx": code }, language: "tsx" });
  assert.deepEqual(run.failures, []);
  return run.outputs[0]!.data as unknown as StyledJsxFile;
}

const page = (body: string, head = "") => `${head}export default (p: { c: string; o: boolean }) => ${body};\n`;
const CSS = 'import css from "styled-jsx/css";\n';

const cases: Record<string, { code: string; blocks?: [string, string][]; tags?: string[] }> = {
  scoped: { code: page("<div><p /><style jsx>{`p { color: red }`}</style></div>"), blocks: [["scoped", "literal"]] },
  fragment: { code: page('<><p /><style jsx>{"p { color: red }"}</style></>'), blocks: [["scoped", "literal"]] },
  interpolated: { code: page("<div><p /><style jsx>{`p { color: ${p.c} }`}</style></div>"), blocks: [["scoped", "interpolated"]] },
  binding: { code: page("<div><p /><style jsx>{styles}</style></div>", 'import styles from "./s";\n'), blocks: [["scoped", "external"]] },
  global: { code: page("<div><p /><style jsx global>{`p { color: red }`}</style></div>"), blocks: [["global", "literal"]] },
  "jsx={false} still compiles": { code: page("<div><p /><style jsx={false}>{`p { color: red }`}</style></div>"), blocks: [["scoped", "literal"]] },
  "global without jsx": { code: page("<div><p /><style global>{`p { color: red }`}</style></div>") },
  "plain style": { code: page("<div><p /><style>{`p { color: red }`}</style></div>") },
  "block that is the whole tree": { code: page("<style jsx>{`p { color: red }`}</style>"), blocks: [["none", "literal"]] },
  "block in an expression": { code: page("<div><p />{p.o && <style jsx>{`p { color: red }`}</style>}</div>"), blocks: [["none", "literal"]] },
  "css tags": {
    code: `${CSS}export const a = css\`p {}\`;\nexport const b = css.global\`p {}\`;\nexport const c = css.resolve\`p {}\`;\n`,
    tags: ["css", "global", "resolve"],
  },
  "named css tags": { code: 'import { resolve } from "styled-jsx/css";\nexport const a = resolve`p {}`;\n', tags: ["resolve"] },
};

for (const [name, expected] of Object.entries(cases)) {
  test(name, async () => {
    const found = await read(expected.code);
    assert.deepEqual(found.blocks.map((b) => [b.scope, b.css]), expected.blocks ?? []);
    assert.deepEqual(found.cssTags.map((t) => t.kind), expected.tags ?? []);
    const output = compile(expected.code);
    assert.equal(output !== reprint(expected.code), found.needsCompiler, `changed by the compiler:\n${output}`);
    // A scoped rule selects by a jsx- class and a global one doesn't. Either puts that class on the element beside
    // the block; an untransformed one puts none.
    if (found.blocks.length && found.blocks[0]!.css === "literal") {
      const [{ scope }] = found.blocks as [StyledJsxFile["blocks"][number]];
      assert.equal(/p\.jsx-/.test(output), scope === "scoped", output);
      assert.equal(/<p className=/.test(output), scope !== "none", output);
    }
  });
}

test("a block the compiler rejects is unknown", async () => {
  for (const body of ["<div><style jsx>{p.c}</style></div>", "<div><style jsx /></div>", "<div><style jsx>a</style></div>"]) {
    assert.throws(() => compile(page(body)), /JSX Style tag/);
    assert.deepEqual((await read(page(body))).unknown.map((u) => u.why), ["children"]);
  }
});

test("macro, require and re-export are unknown", async () => {
  for (const [code, why] of [
    ['import css from "styled-jsx/macro";\nexport const a = css.resolve`p {}`;\n', "macro"],
    ['const css = require("styled-jsx/css");\n', "require"],
    ['export { default as css } from "styled-jsx/css";\n', "reexport"],
  ] as const) {
    const found = await read(code);
    assert.deepEqual(found.unknown.map((u) => u.why), [why]);
    assert.equal(found.usesStyledJsx, true);
    assert.equal(compile(code), reprint(code), "the compiler leaves it as written");
  }
});

test("style registry", async () => {
  const found = await read(`import { StyleRegistry, createStyleRegistry, useStyleRegistry as use } from "styled-jsx";
export function R({ children }: { children: React.ReactNode }) {
  const registry = createStyleRegistry();
  const other = use();
  return <StyleRegistry registry={registry}>{children}</StyleRegistry>;
}
`);
  assert.deepEqual([found.registry.sort(), found.providers, found.needsCompiler, found.usesStyledJsx], [[3, 4], [5], false, true]);
});
