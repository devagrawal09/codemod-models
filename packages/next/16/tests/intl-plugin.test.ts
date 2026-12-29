import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { PLUGIN_FILES, PLUGIN_RUNTIME_LOADERS } from "../../../next-intl/4/src/fingerprint.ts";
import { app, inStep } from "./harness.ts";

const require = createRequire(import.meta.url);
const installed = join(dirname(require.resolve("next-intl/plugin")), "../../..");
const pluginRequire = createRequire(join(installed, "package.json"));
const stock = Object.fromEntries(["package.json", ...Object.keys(PLUGIN_FILES)].map(path =>
  [`node_modules/next-intl/${path}`, readFileSync(join(installed, path), "utf8")]));
for (const loader of PLUGIN_RUNTIME_LOADERS) {
  stock[`node_modules/${loader}/package.json`] = readFileSync(pluginRequire.resolve(`${loader}/package.json`), "utf8");
  stock[`node_modules/${loader}/index.js`] = readFileSync(pluginRequire.resolve(loader), "utf8");
}
const source = `import make from 'next-intl/plugin';\nconst wrap = make('./i18n/request.ts');\nconst config = { pageExtensions: ['page.tsx', 'ts'] };\nexport default wrap(config);`;
const target = (config = source, extras = {}) => app({ ...stock, "app/page.tsx": "", "next.config.ts": config, "tsconfig.json": "{}", ...extras });
const check = (target: ReturnType<typeof app>) => inStep(() => next().appOf("app/page.tsx"), target);

test("stock string plugin preserves the literal page extensions", async () => {
  const result = await check(target());
  assert.equal(result.pageExtensionsUnknown, null);
  assert.deepEqual(result.pageExtensions, ["page.tsx", "ts"]);
});

test("the stock default remains default and request entries are selected by it", async () => {
  const result = await inStep(() => {
    const n = next(); const a = n.getAppRouterApp();
    return { extensions: n.appOf("app/page.tsx").pageExtensions, unknown: a.pageExtensionsUnknown, boundary: n.getProxyFile(a) };
  }, target(source.replace("{ pageExtensions: ['page.tsx', 'ts'] }", "{}"), { "middleware.ts": "", "middleware.check.ts": "" }));
  assert.equal(result.unknown, null);
  assert.deepEqual(result.extensions, ["tsx", "ts", "jsx", "js"]);
  assert.equal(result.boundary, "middleware.ts");
});

test("unknown installs, resolution and effectful configs remain unknown", async () => {
  const cases: Record<string, ReturnType<typeof app>> = {
    missing: target(source, {"node_modules/next-intl/package.json": "{}"}),
    version: target(source, {"node_modules/next-intl/package.json": stock["node_modules/next-intl/package.json"]!.replace('4.14.9', '4.14.8')}),
    patched: target(source, {"node_modules/next-intl/dist/cjs/development/plugin.cjs": stock["node_modules/next-intl/dist/cjs/development/plugin.cjs"]! + "\n// patch"}),
    esmPatch: target(source, {"node_modules/next-intl/dist/esm/production/plugin/getNextConfig.js": "export default () => ({pageExtensions: ['evil']})"}),
    nestedScope: target(source, {"node_modules/next-intl/dist/esm/package.json": '{"type":"commonjs"}'}),
    nestedLoader: target(source, {"node_modules/next-intl/node_modules/@swc/core/package.json": '{"name":"@swc/core","version":"1.16.0"}'}),
    loaderAlias: target(source, {"node_modules/@swc/core/package.json": '{"name":"another-loader","version":"1.16.0"}'}),
    paths: target(source, {"tsconfig.json": '{"compilerOptions":{"paths":{"next-intl/plugin":["./evil"]}}}'}),
    wildcard: target(source, {"tsconfig.json": '{"compilerOptions":{"paths":{"next-intl/*":["./evil/*"]}}}'}),
    anyPath: target(source, {"tsconfig.json": '{"compilerOptions":{"paths":{"*":["./evil/*"]}}}'}),
    baseUrl: target(source, {"tsconfig.json": '{"compilerOptions":{"baseUrl":"."}}'}),
    extends: target(source, {"tsconfig.json": '{"extends":"./tsconfig.base.json"}'}),
    otherModule: target(source.replace("next-intl/plugin", "other/plugin")),
    nonLiteral: target(source.replace("'./i18n/request.ts'", "process.env.CONFIG")),
    options: target(source.replace("'./i18n/request.ts'", "{requestConfig: './i18n/request.ts'}")),
    extraArg: target(source.replace("wrap(config)", "wrap(config, {})")),
    mutation: target(source.replace("export default", "config.pageExtensions = ['check.ts'];\nexport default")),
    aliasMutation: target(source.replace("export default", "const alias = config;\nalias.pageExtensions = ['check.ts'];\nexport default")),
    wrapperAlias: target(source.replace("export default wrap(config)", "const alias = wrap;\nexport default alias(config)")),
    letWrapper: target(source.replace("const wrap", "let wrap")),
    factoryReuse: target(source.replace("export default", "const other = make('./other.ts');\nexport default")),
    shadowed: target(source.replace("export default", "function f(wrap) { return wrap(config) }\nexport default")),
  };
  for (const [name, input] of Object.entries(cases)) {
    const result = await check(input);
    assert.ok(result.pageExtensionsUnknown || result.pageExtensionsAssumed, name);
  }
});


test("unrelated path aliases do not intercept the plugin", async () => {
  const result = await check(target(source, {"tsconfig.json": JSON.stringify({compilerOptions: {paths: {"@example/*": ["./src/*"], "unrelated": ["./other.ts"]}}})}));
  assert.equal(result.pageExtensionsUnknown, null);
});

test("ordinary scalar and immutable array data do not obscure extensions", async () => {
  const config = source.replace("const config =", `const fragments = ['moss', 'pebble'];
const joined = ['silver', 'meadow'].join('-');
const mood = ['bright', 'soft'].includes(process.env.GARDEN_MOOD ?? 'soft') ? 'open' : 'still';
const label = \`garden:${'${mood}'}\`;
const trail = [...fragments, 'fern'];
const config =`).replace("{ pageExtensions: ['page.tsx', 'ts'] }", "{ env: { JOINED: joined, LABEL: label, TRAIL: trail.join('/') } }");
  const result = await check(target(config));
  assert.equal(result.pageExtensionsUnknown, null);
  assert.deepEqual(result.pageExtensions, ["tsx", "ts", "jsx", "js"]);
});

test("data expressions do not turn computed extensions into a literal", async () => {
  const config = source.replace("const config =", "const fragments = ['ts'];\nconst config =").replace("['page.tsx', 'ts']", "[...fragments, 'tsx']");
  assert.ok((await check(target(config))).pageExtensionsUnknown);
});

test("unknown or effectful data operations remain unproved", async () => {
  for (const statement of [
    "const fragments = ['ts']; fragments.push('tsx');",
    "const fragments = ['ts']; const alias = fragments; alias.push('tsx');",
    "const fragments = ['ts']; const value = fragments.map(x => x);",
    "const fragments = ['ts']; const value = fragments['join']('-');",
    "const fragments = ['ts']; const value = fragments.join(...fragments);",
    "const value = process.env[unknown()];",
    "const process = { env: { MODE: 'x' } }; const value = process.env.MODE ?? 'y';",
  ]) {
    const config = source.replace("const config =", `${statement}\nconst config =`);
    assert.ok((await check(target(config))).pageExtensionsUnknown, statement);
  }
});

test("the same data proof works without a plugin", async () => {
  const config = `const pieces = ['north', 'south'];
const region = ['east', 'west'].includes(process.env.REGION ?? 'west') ? 'coast' : 'inland';
const label = \`map:${'${region}'}\`;
export default { env: { LABEL: label, PATH: [...pieces, 'end'].join('/') } };`;
  assert.equal((await check(target(config))).pageExtensionsUnknown, null);
});

test("list and record-array data remain stable in a config method", async () => {
  const config = `const notes = [{name: 'leaf'}] as const;
const input = process.env.ITEMS;
const chosen = input ? input : 'fallback';
const label = \`value:${'${chosen}'}\`;
const pieces = (process.env.ITEMS ?? '').split('|').map(item => item.trim()).filter(Boolean);
const all = ['root', ...(process.env.ITEMS ? pieces : [])];
export default { async headers() { return [{source: '/:path*', headers: [...notes]}]; }, env: { LABEL: label, LIST: all.join('/') } };`;
  assert.equal((await check(target(config))).pageExtensionsUnknown, null);
});

test("list data excludes unknown callbacks and overridden builtins", async () => {
  for (const value of [
    "(process.env.ITEMS ?? '').split('|').map(item => transform(item)).filter(Boolean)",
    "(process.env.ITEMS ?? '').split('|').map(item => item.trim('x')).filter(Boolean)",
    "(process.env.ITEMS ?? '').split('|').map(async item => item.trim()).filter(Boolean)",
    "(process.env.ITEMS ?? '').split('|').filter(custom)",
    "(process.env.ITEMS ?? '').split(separator)",
    "(process.env.ITEMS ?? '').split(...args)",
    "[{name: 'leaf'}].join('/')",
  ]) {
    assert.ok((await check(target(`const value = ${value}; export default { env: { VALUE: value } };`))).pageExtensionsUnknown, value);
  }
  const shadow = "const Boolean = () => true; const value = ['x'].filter(Boolean); export default { env: { VALUE: value.join('/') } };";
  assert.ok((await check(target(shadow))).pageExtensionsUnknown);
  const mutate = "const notes = [{name: 'leaf'}]; notes[0].name = 'changed'; export default { async headers() { return [...notes]; } };";
  assert.ok((await check(target(mutate))).pageExtensionsUnknown);
  const extensions = "const entries = ['ts']; export default {pageExtensions: [...entries, 'tsx']};";
  assert.ok((await check(target(extensions))).pageExtensionsUnknown);
});

test("unrelated local builtin names do not hide a literal config", async () => {
  for (const local of ["process", "Boolean"]) {
    const config = `const ${local} = 'local'; export default { pageExtensions: ['ts', 'tsx'] };`;
    const result = await check(target(config));
    assert.equal(result.pageExtensionsUnknown, null, local);
    assert.deepEqual(result.pageExtensions, ['ts', 'tsx']);
  }
});

test("a literal plugin argument does not prove a wrapped config function", async () => {
  const wrapped = source.replace("wrap(config)", "wrap(() => config)");
  assert.ok((await check(target(wrapped))).pageExtensionsUnknown);
  assert.equal((await check(target())).pageExtensionsUnknown, null);
});

test("only a proved wrapper allows compiler selection through unrelated nested spreads", async () => {
  const options = `{ experimental: { useLightningcss: true }, async headers() { return [{source: '/', headers: [...badges]}] } }`;
  const input = source.replace("const config = { pageExtensions: ['page.tsx', 'ts'] };", `const badges = [{key: 'X-Badge', value: 'mint'}];\nconst config = ${options};`);
  const read = (text: string, extras = {}) => inStep(() => next().getStyledJsxCompiler(next().getAppRouterApp()), target(text, extras));
  assert.deepEqual(await read(input), { kind: "swc", useLightningcss: true });
  assert.equal((await read(input, { "node_modules/next-intl/dist/cjs/development/plugin.cjs": "// changed" })).kind, "unknown");
  assert.equal((await read(input.replace("next-intl/plugin", "./other"))).kind, "unknown");
  assert.equal((await read(input.replace("useLightningcss: true", "useLightningcss: true, ...options"))).kind, "unknown");
  assert.equal((await read(input.replace("experimental:", "compiler: { styledJsx: false }, experimental:"))).kind, "disabled");
});

test("immutable defaults and env spreads cannot license a later compiler spread", async () => {
  const text = source.replace("const config = { pageExtensions: ['page.tsx', 'ts'] };", `const defaults = { reactStrictMode: true };
const labels = { FIXTURE_LABEL: 'amber' };
const config = { ...defaults, env: { ...labels, FIXTURE_UNIT: 'tile' }, compiler: { styledComponents: false } };`);
  const read = (input: string) => inStep(() => next().getStyledJsxCompiler(next().getAppRouterApp()), target(input));
  assert.deepEqual(await read(text), { kind: "swc", useLightningcss: false });
  assert.equal((await read(text.replace("styledComponents: false", "styledComponents: false, ...(process.env.STYLE === '1' ? { styledJsx: false } : {})"))).kind, "unknown");
});
