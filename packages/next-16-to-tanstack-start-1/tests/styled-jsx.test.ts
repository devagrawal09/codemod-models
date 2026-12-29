import { test } from "node:test";
import assert from "node:assert/strict";
import { LAYOUT, manifest, migrate, outputOf } from "./harness.ts";

const block = `'use client';
export default function Box() { return <div className="tile"><style jsx>{\`.tile { color: red }\`}</style>tile</div>; }
`;
const proof = {
  "package.json": manifest({ dependencies: { next: "16.4.6", react: "19.2.7", "react-dom": "19.2.7" } }),
  "node_modules/next/package.json": '{"name":"next","version":"16.4.6","dependencies":{"styled-jsx":"5.1.6"}}',
  "node_modules/styled-jsx/package.json": '{"name":"styled-jsx","version":"5.1.6"}',
  "tsconfig.json": '{"compilerOptions":{"jsx":"react-jsx"}}',
};

test("a scoped client component is compiled by a pinned pair, without rewriting the authored tags", async () => {
  const files = { ...proof, "tsconfig.json": '{"include":["next-env.d.ts","components/**/*.tsx"],"compilerOptions":{"jsx":"react-jsx"}}', "components/Box.tsx": block };
  const out = await migrate(files);
  assert.ok(out["vite.config.ts"]!.includes('styledJsx({"useLightningcss":false})'));
  assert.match(out["src/start/styled-jsx.ts"]!, /transform\(code/);
  assert.equal(out["components/Box.tsx"], undefined);
  const pkg = JSON.parse(out["package.json"]!);
  assert.equal(pkg.devDependencies["@swc/core"], "1.15.47");
  assert.equal(pkg.devDependencies["@swc/plugin-styled-jsx"], "13.19.0");
  assert.equal(pkg.dependencies["styled-jsx"], "5.1.6");
  assert.deepEqual(JSON.parse(out["tsconfig.json"]!).include, ["components/**/*.tsx", "src/start/styled-jsx-env.d.ts"]);
  assert.ok(!(await outputOf(files)).flagged.some(({ file, why }) =>
    file === "components/Box.tsx" && why.includes("styled-jsx")));
});

test("a disabled compiler, Babel, or a conflicting target dependency does not clear the style warning", async () => {
  for (const extra of [
    { "next.config.ts": "export default { compiler: { styledJsx: false } };" },
    { ".babelrc": '{"presets":["next/babel"]}' },
    { "package.json": manifest({ devDependencies: { "@swc/core": "^1.16.32" } }) },
    { "next.config.ts": "const config = {};\nObject.assign(config, { compiler: { styledJsx: false } });\nexport default config;" },
  ] as Record<string, string>[]) {
    const files = { ...proof, ...extra, "components/Box.tsx": block };
    assert.equal((await migrate(files))["src/start/styled-jsx.ts"], undefined);
    assert.ok((await outputOf(files)).flagged.some(({ file, line, why }) =>
      file === "components/Box.tsx" && line === 2 && /styled-jsx.*not converted/.test(why)));
  }
});

test("Next's literal styled-jsx config travels separately from other compiler options", async () => {
  const files = {
    "components/Box.tsx": block,
    "next.config.ts": "export default { compiler: { removeConsole: true, styledJsx: { useLightningcss: true } } };",
  };
  const out = await migrate(files);
  assert.ok(out["vite.config.ts"]!.includes('styledJsx({"useLightningcss":true})'));
  assert.match(out["app.config.ts"]!, /compiler: \{ styledJsx: \{ useLightningcss: true \} \}/);
  assert.doesNotMatch(out["app.config.ts"]!, /removeConsole/);
  assert.ok((await outputOf(files)).dropped.every(item => item.key !== "styledJsx"));
});

test("one rejected styled-jsx tag keeps another tag on the same line flagged", async () => {
  const files = { "components/Dual.tsx": `'use client';\nexport default () => <div><style jsx>{\`p {}\`}</style><style jsx /></div>;\n` };
  const { flagged } = await outputOf(files);
  assert.deepEqual(flagged.filter(flag => flag.file === "components/Dual.tsx").map(({ line }) => line), [2, 2]);
  const good = { "components/Dual.tsx": files["components/Dual.tsx"].replace("<style jsx />", "<style media=\"print\" />") };
  assert.ok((await migrate(good))["src/start/styled-jsx.ts"]);
  assert.ok(!(await outputOf(good)).flagged.some(flag => flag.file === "components/Dual.tsx"));
});

test("a reachable workspace component enables the compiler and preserves the separate next/jest finding", async () => {
  const root = {
    "package.json": manifest({
      private: true, workspaces: ["packages/*"], dependencies: { next: "16.4.6", react: "19.2.7", "react-dom": "19.2.7", ui: "workspace:*" },
    }),
    "packages/ui/package.json": '{"name":"ui","main":"Box.tsx"}',
    "packages/no-entry/package.json": '{"name":"no-entry","main":"Box.tsx"}',
    "packages/no-entry/Box.tsx": block,
    "jest.config.js": 'import nextJest from "next/jest.js";\nexport default nextJest({ dir: "./" })({});',
  };
  const files = { ...root, "packages/ui/Box.tsx": block };
  assert.ok((await migrate(files))["src/start/styled-jsx.ts"]);
  assert.ok((await outputOf(files)).flagged.some(({ file, why }) => file === "jest.config.js" && /next\/jest compiled styled-jsx/.test(why)));
  assert.equal((await migrate({ ...root, "packages/ui/Box.tsx": block.replace("<style jsx>", "<style>") }))["src/start/styled-jsx.ts"], undefined);
});

test("the SWC build covers mixed styles, while registry and MDX stay visible and plain styles do not trigger", async () => {
  const files = {
    ...proof,
    "components/Static.tsx": block,
    "components/Mixed.tsx": block.replace("tile</div>", "<style jsx>{`p { color: ${tone} }`}</style>tile</div>"),
    "components/Registry.tsx": `'use client';\nimport { useStyleRegistry } from "styled-jsx";\nexport function Registry() { return useStyleRegistry(); }`,
    "app/layout.tsx": LAYOUT.replace("{children}", "{children}<style jsx>{`body { color: red }`}</style>"),
    "content/demo.mdx": "# Heading\n\n<style jsx>{`p { color: red }`}</style>\n",
    "content/plain.mdx": "# Heading\n\n<style>{`p { color: blue }`}</style>\n",
    "components/Plain.tsx": block.replace("<style jsx>", "<style>"),
  };
  const styles = (await outputOf(files)).flagged.filter(({ why }) => why.includes("styled-jsx"));
  for (const [file, line] of [["components/Registry.tsx", 3], ["app/layout.tsx", 4], ["content/demo.mdx", 3]] as const) {
    assert.ok(styles.some(flag => flag.file === file && flag.line === line), `${file}:${line}`);
  }
  assert.ok(!styles.some(({ file }) => /(?:Static\.tsx|Mixed\.tsx|Plain\.tsx|plain\.mdx)$/.test(file)));
});
