// next.config: finding the object through wrappers, reading and editing options.
import { test } from "node:test";
import assert from "node:assert/strict";
import { app, inStep } from "./harness.ts";

const withConfig = (text: string, file = "next.config.ts") => app({ [file]: text, "app/page.tsx": "" });

const mappedRules = "const rules = sections.map(section => ({ source: `/s/${section}`, destination: `/docs/${section}`, permanent: true }));";
const mappedHeaders = "const rules = sections.map(section => ({ key: `X-${section}`, value: `${section}` }));";
const sectionNames = `const sections = ["paper", "ink"] as const;`;
const ruleMethod = `async redirects() { return [{ source: "/old", destination: "/new", permanent: false }, ...rules]; }`;
const nestedRuleMethod = `async headers() { return [{ source: "/assets", headers: [...rules] }]; }`;
const timestamp = `env: { BUILD_TIMESTAMP: new Date().toISOString() }`;
const configWithOptions = (options = "") => `
import type { NextConfig } from "next";
const config: NextConfig = { pageExtensions: ["route.ts"], ${options} };
export default config;
`;

test("isolated mappings and an env timestamp preserve the literal convention extensions", async () => {
  for (const [locals, options] of [
    [`${sectionNames}\n${mappedRules}`, ""],
    ["", timestamp],
    [`${sectionNames}\n${mappedRules}`, `${timestamp}, ${ruleMethod}`],
    [`${sectionNames.replace(" as const", "")}\n${mappedRules.replace("section =>", "(section: string) =>")}`, ruleMethod],
    [`${sectionNames}\n${mappedHeaders}`, nestedRuleMethod],
  ] as const) {
    const target = {
      ...withConfig(`${locals}\n${configWithOptions(options)}`),
      "proxy.route.ts": "",
      "proxy.ts": "",
    };
    const result = await inStep(() => {
      const n = next();
      const app = n.getAppRouterApp();
      const spreads = n.getNextConfig(app)?.unknownOptions ?? [];
      return {
        extensions: n.appOf("package.json").pageExtensions,
        unknown: app.pageExtensionsUnknown,
        proxy: n.getProxyFile(app),
        spreads: spreads.map(({ option, dataOnly }) => [option ?? null, dataOnly ?? null]),
      };
    }, target);
    assert.equal(result.unknown, null);
    assert.deepEqual(result.extensions, ["route.ts"]);
    assert.equal(result.proxy, "proxy.route.ts");
    assert.deepEqual(result.spreads, options.includes(ruleMethod) ? [["redirects", true]]
      : options.includes(nestedRuleMethod) ? [["headers", true]] : []);
  }
});

test("object mappings do not prove callbacks, custom iteration, or arbitrary spreads", async () => {
  const unknown = (text: string) => inStep(() => next().getAppRouterApp().pageExtensionsUnknown, withConfig(text));
  const config = configWithOptions(ruleMethod);
  for (const [locals, options] of [
    [`const sections = ["ink", , "paper"]; ${mappedRules}`, config],
    [`const sections = ["ink", external]; ${mappedRules}`, config],
    [`const sections = ["ink", true]; ${mappedRules}`, config],
    [`let sections = ["ink"]; ${mappedRules}`, config],
    [`const other = ["ink"]; const sections = [...other]; ${mappedRules}`, config],
    [`${sectionNames} sections.map = () => []; ${mappedRules}`, config],
    [`${sectionNames} Array.prototype.map = () => []; ${mappedRules}`, config],
    [`${sectionNames} ${mappedRules.replace(".map", "?.map")}`, config],
    [`${sectionNames} ${mappedRules.replace(".map(", ".map?.(")}`, config],
    [`${sectionNames} ${mappedRules} const alias = rules; alias.push({});`, config],
    [`${sectionNames} ${mappedRules} const alias = rules;`, configWithOptions(ruleMethod.replace("...rules", "...alias"))],
    [`${sectionNames} ${mappedRules}`, configWithOptions(ruleMethod.replace("...rules", "...other"))],
    [`${sectionNames} ${mappedRules}`, configWithOptions(ruleMethod.replace("...rules", "...loadRules()"))],
    [`${sectionNames} ${mappedRules}`, configWithOptions(ruleMethod.replace("...rules", "{...rules}"))],
    [`${sectionNames} ${mappedRules}`, configWithOptions(`redirects: [...rules]`)],
    [`${sectionNames} ${mappedRules}`, `${config} config.pageExtensions.push("other.ts");`],
    [`${sectionNames} ${mappedRules}`, config.replace("export default config", "export default wrap(config)")],
    ...[
      "(section = load()) => ({ source: `/s/${section}` })",
      "(section, index) => ({ source: `/s/${section}` })",
      "(...section) => ({ source: `/s/${section}` })",
      "async section => ({ source: `/s/${section}` })",
      "sections => ({ source: `/s/${sections}` })",
      "function (section) { return { source: `/s/${section}` }; }",
      "section => ({ get source() { return `/s/${section}`; } })",
      "section => ({ [section]: true })",
      "section => ({ __proto__: false })",
      "section => ({ source: `/s/${section.trim()}` })",
      "section => ({ source: `/s/${rules}` })",
      "section => (sections.push(section), { permanent: true })",
      "section => { sections.push(section); return { permanent: true }; }",
    ].map(callback => [`${sectionNames} const rules = sections.map(${callback});`, config] as const),
  ] as const) {
    const text = `${locals}\n${options}`;
    assert.ok(await unknown(text), text);
  }
});

test("the env timestamp requires the ambient no-arg Date and a direct env value", async () => {
  const unknown = (text: string) => inStep(() => next().getAppRouterApp().pageExtensionsUnknown, withConfig(text));
  for (const text of [
    `const Date = () => ({}); ${configWithOptions(timestamp)}`,
    `${configWithOptions(timestamp)} const Date = () => ({});`,
    `const clock = (Date: unknown) => "local"; ${configWithOptions(timestamp)}`,
    `Date.prototype.toISOString = () => "changed"; ${configWithOptions(timestamp)}`,
    configWithOptions(timestamp.replace("Date()", "Date(0)")),
    configWithOptions(timestamp.replace("toISOString()", "toISOString(0)")),
    configWithOptions(timestamp.replace(".toISOString", '["toISOString"]')),
    configWithOptions(timestamp.replace(".toISOString", "?.toISOString")),
    configWithOptions(timestamp.replace("toISOString()", "toISOString?.()")),
    configWithOptions(timestamp.replace("new Date()", "new globalThis.Date()")),
    configWithOptions(`redirects() { return new Date().toISOString(); }`),
  ]) {
    assert.ok(await unknown(text), text);
  }
});

test("Turbopack alias facts distinguish patterns, lists, and conditional targets from opaque syntax", async () => {
  const fact = await inStep(() => {
    const root = parseFile("next.config.ts").root();
    const option = root.find({ rule: { kind: "pair", has: { field: "key", regex: "^turbopack$" } } })!;
    const read = turbopackAliasFacts(option);
    return {
      only: read.onlyAlias,
      unknown: read.unknownOption,
      entries: read.entries?.map(({ name, wildcard, target }) => [
        name, wildcard, target.kind,
        target.kind === "conditions" ? target.conditions.map(({ name, target }) => [name, target.kind]) : null,
      ]),
    };
  }, withConfig(`export default { turbopack: { resolveAlias: {
    "paint": "./color.ts",
    "paint/*": ["./primary/*", "./fallback/*"],
    "surface": { browser: "./client.ts", default: ["./neutral.ts"] },
    ...overrides,
  } } };`));
  assert.deepEqual(fact, {
    only: true,
    unknown: false,
    entries: [
      ["paint", false, "string", null],
      ["paint/*", true, "list", null],
      ["surface", false, "conditions", [["browser", "string"], ["default", "list"]]],
      [null, false, "unknown", null],
    ],
  });
});

test("nested spread facts name their option, top-level unknowns do not", async () => {
  const flags = await inStep(() => next().getNextConfig(next().getAppRouterApp())!.unknownOptions, withConfig(`export default {
  ...defaults,
  async headers() { return [...rules]; },
  transpilePackages: [...packages],
  [name]: value,
};`));
  assert.deepEqual(flags.filter(({ why }) => /spread options|computed option keys/.test(why)).map(({ line, option }) => [line, option ?? null]),
    [[2, null], [3, "headers"], [4, "transpilePackages"], [5, null]]);
});

test("effective config finds the nearest supported ancestor before unsupported names, with Next's filename order", async () => {
  const workspace = {
    "package.json": JSON.stringify({ name: "workspace", private: true, workspaces: ["apps/*"] }),
    "apps/web/package.json": app({})["package.json"],
    "apps/web/src/app/page.page.tsx": "",
    "apps/web/src/proxy.page.ts": "export function proxy() {}",
    "apps/web/next.config.cjs": "module.exports = {};",
    "next.config.js": 'module.exports = { pageExtensions: ["page.tsx", "page.ts"] };',
    "next.config.mjs": 'export default { pageExtensions: ["tsx"] };',
  };
  const probe = () => {
    const n = next();
    const a = n.getAppRouterApp("apps/web");
    return [a.configFile, a.inheritedConfigFile ?? null, n.getNextConfig(a)?.file, n.getProxyFile(a), n.getAppRouterFiles(a).map(r => r.file)];
  };
  assert.deepEqual(await inStep(probe, workspace), [null, "next.config.js", "next.config.js", "src/proxy.page.ts", ["apps/web/src/app/page.page.tsx"]]);
  assert.deepEqual(await inStep(probe, {
    ...workspace, "apps/next.config.mjs": 'export default { pageExtensions: ["tsx"] };',
  }), [null, "apps/next.config.mjs", "apps/next.config.mjs", null, []]);
  assert.deepEqual(await inStep(probe, {
    ...workspace, "apps/web/next.config.ts": 'export default { pageExtensions: ["tsx"] };',
  }), ["apps/web/next.config.ts", null, "apps/web/next.config.ts", null, []]);
});

test("the whole top-level scope must not shadow CommonJS names or redeclare a config binding", async () => {
  const probe = () => next().getAppRouterApp().pageExtensionsUnknown;
  const define = `module.exports = { pageExtensions: ["page.ts", "tsx"] };`;
  for (const [source, reason] of [
    [`${define} function module() {}`, /shadows module/],
    [`${define} var exports = {};`, /shadows exports/],
    [`${define} function require() {}`, /shadows require/],
    [`${define} class module {}`, /shadows module/],
    [`${define} const { require } = loaders;`, /shadows require/],
    [`${define} const { native: { exports = {} } } = data;`, /shadows exports/],
    [`${define} for (var { module } of loaders) {}`, /shadows module/],
    [`${define} try {} catch ({ require }) {}`, /shadows require/],
    [`${define} import { load as require } from "./loader";`, /shadows require/],
    [`${define} import * as exports from "./loader";`, /shadows exports/],
    [`var config = { pageExtensions: ["page.ts", "tsx"] }; module.exports = config; function config() {}`, /config is redeclared/],
    [`const config = {}; module.exports = config; { var config; }`, /config is redeclared/],
    [`module.exports = require("not-installed-plugin")({}); function require() {}`, /shadows require/],
    [`${define} globalThis.module = {};`, /access to globalThis/],
    [`${define} global["\\x72equire"] = loader;`, /access to global/],
    [`${define} Reflect.set(globalThis, "exports", {});`, /access to globalThis/],
  ] as const) {
    assert.match((await inStep(probe, withConfig(source, "next.config.js")))?.why ?? "", reason, source);
  }
  for (const [declaration, name] of [
    ['import module = require("./loader");', "module"],
    ["import require = other.load;", "require"],
    ["enum exports { One }", "exports"],
    ["namespace module { export const a = 1; }", "module"],
  ] as const) {
    assert.match((await inStep(probe, withConfig(`${define} ${declaration}`)))?.why ?? "", new RegExp(`shadows ${name}`));
  }
});

test("erased TypeScript declarations and use strict don't obscure literal pageExtensions", async () => {
  const probe = () => {
    const n = next();
    const config = n.getAppRouterApp();
    return [config.pageExtensionsUnknown, n.getProxyFile(config)];
  };
  for (const source of [
    `"use strict"; const config = { pageExtensions: ["page.ts"] }; module.exports = config;`,
    `import type { NextConfig } from "next"; type module = NextConfig; interface exports extends NextConfig {}
export type Public = NextConfig;
const config = { pageExtensions: ["page.ts"] } satisfies NextConfig; export default config;`,
    `export default async function (): Promise<{ pageExtensions: string[] }> {
  "use strict";
  type Extension = string;
  interface Config { pageExtensions: Extension[] }
  return { pageExtensions: ["page.ts"] } satisfies Config;
}`,
  ]) {
    assert.deepEqual(await inStep(probe, { ...withConfig(source), "proxy.page.ts": "export function proxy() {}" }),
      [null, "proxy.page.ts"], source);
  }
  // An ordinary import whose local name happens to be `type` is not erased.
  assert.match((await inStep(() => next().getAppRouterApp().pageExtensionsUnknown, withConfig(
    `import type from "missing-runtime-package"; export default { pageExtensions: ["page.ts"] };`,
  )))?.why ?? "", /cannot prove pageExtensions/);
});

test("pageExtensions uses cooked literals and fully static concatenations to select the convention", async () => {
  const read = () => {
    const n = next();
    const a = n.getAppRouterApp();
    return { file: n.getProxyFile(a), uncertain: a.pageExtensionsUnknown?.why ?? null };
  };
  for (const expression of [
    `"page.ts"`,
    String.raw`"page\.ts"`,
    String.raw`"page\x2ets"`,
    "`page\\u{2e}ts`",
    `"pa" + ('ge' + ".ts")`,
    '"page\\\r\n.ts"',
  ]) {
    const target = withConfig(`export default { pageExtensions: [${expression}] };`, "next.config.mjs");
    assert.deepEqual(await inStep(read, { ...target, "proxy.page.ts": "export function proxy() {}" }),
      { file: "proxy.page.ts", uncertain: null }, expression);
  }
  const escapedKey = withConfig(String.raw`export default { page\u0045xtensions: ["page.ts"] };`, "next.config.mjs");
  assert.match((await inStep(read, escapedKey)).uncertain ?? "", /escaped name/);
  for (const expression of ["`page.${ext}`", '"page." + ext', '"page." + 1n', '"page.ts",, "tsx"']) {
    const target = withConfig(`export default { pageExtensions: [${expression}] };`);
    assert.match((await inStep(read, target)).uncertain ?? "", /cannot determine pageExtensions statically/, expression);
  }
});

test("an unproved config never establishes pageExtensions (odd spellings, effects and scopes)", async () => {
  const probe = () => next().getAppRouterApp().pageExtensionsUnknown;
  const init = `const config = { pageExtensions: ["tsx"] };`;
  const done = `export default config;`;
  const writes = [
    String.raw`con\u0066ig.pageExtensions = ["page.ts"];`,
    String.raw`config.page\u0045xtensions = ["page.ts"];`,
    String.raw`config["\x70ageExtensions"] = ["page.ts"];`,
    `const c = config; c.pageExtensions = ["page.ts"];`,
    `const { pageExtensions: a } = config; a.push("page.ts");`,
    `function set(c) { c.pageExtensions = ["page.ts"]; } set(config);`,
    `((c) => { c.pageExtensions = ["page.ts"]; })(config);`,
    `Object.assign(config, { pageExtensions: ["page.ts"] });`,
    `Object.defineProperty(config, "pageExtensions", { value: ["page.ts"] });`,
    `Reflect.set(config, "pageExtensions", ["page.ts"]);`,
    `delete config.pageExtensions;`,
    `config.pageExtensions.splice(0, 1, "page.ts");`,
    `eval('config.pageExtensions = ["page.ts"]');`,
    `Function("c", 'c.pageExtensions = ["page.ts"]')(config);`,
    `const key = "pageExtensions"; config[key] = ["page.ts"];`,
    `const copy = { config }; copy.config.pageExtensions = ["page.ts"];`,
    `const spec = "./plugin.js"; require(spec)(config);`,
    `const spec = "./plugin.js"; import(spec).then(m => m.default(config));`,
    String.raw`const unrelated\u004eame = 1;`,
    `const untouched = { ["someKey"]: 1 };`,
  ].map(write => `${init}\n${write}\n${done}`);
  for (const source of [...writes,
    `export default { ...unknown(), pageExtensions: ["tsx"] };`,
    `export default { ["pageExtensions"]: ["page.ts"], pageExtensions: ["tsx"] };`,
    `export default { get pageExtensions() { return ["page.ts"]; } };`,
    `export default { __proto__: { pageExtensions: ["page.ts"] } };`,
    `${init} export default function () { const config = { pageExtensions: ["page.ts"] }; return config; }`,
    `${init} export default function (config) { return config; }`,
    `const config = {}; with (config) { pageExtensions = ["page.ts"]; } module.exports = config;`,
  ]) {
    assert.ok(await inStep(probe, withConfig(source, "next.config.js")), source);
  }
  for (const source of [
    `${init} const c = config; export { c as default };`,
    `module.exports = { pageExtensions: ["tsx"] };`,
    String.raw`module["\x65xports"] = { pageExtensions: ["tsx"] };`,
    `const a = { pageExtensions: ["tsx"] }; export default { ...a, async headers() { return []; } };`,
  ]) assert.equal(await inStep(probe, withConfig(source, "next.config.js")), null, source);
});

test("escaped next.config route rules and option keys are read as cooked JS strings", async () => {
  const target = withConfig(String.raw`module.exports = {
    "base\u0050ath": "\x2fdocs",
    redirects() { return [{ "sour\u0063e": "/a\x2fb", destination: "/" + "c\u002fd", permanent: false }]; },
    headers() { return [{ source: "\/x", headers: [{ key: "x\u002dname", value: "a\x20b" }] }]; },
    escapes: ["\0\b\f\n\r\t\v\\\"\'", "\141\8\9", "\u{1F600}", "\uD83D\uDE00"],
  };`, "next.config.js");
  const result = await inStep(() => {
    const n = next();
    const config = n.configOf("app/page.tsx")!;
    return {
      basePath: n.configOptionOf(config, "basePath")?.value,
      redirects: n.configRoutesOf(config, "redirects"),
      headers: n.configRoutesOf(config, "headers"),
      escapes: n.configOptionOf(config, "escapes")?.value,
      matcher: n.middlewareOf("middleware.ts")?.matcher,
    };
  }, { ...target, "middleware.ts": String.raw`export function middleware() {} export const config = { "ma\u0074cher": ["\x2fsecret"] };` });
  assert.deepEqual(result, {
    basePath: "/docs",
    redirects: [{ source: "/a/b", destination: "/c/d", permanent: false }],
    headers: [{ source: "/x", headers: [{ key: "x-name", value: "a b" }] }],
    escapes: ["\0\b\f\n\r\t\v\\\"'", "a89", "😀", "😀"],
    matcher: ["/secret"],
  });
});

test("a config exported through a conditional is found when both branches wrap the same object", async () => {
  const target = withConfig(`const config = { output: "standalone" };\nconst analyzed = withAnalyzer(config);\nexport default process.env.SELF_HOSTED ? analyzed : withSentry(analyzed, {});`);
  const result = await inStep(() => { const n = next(); const config = n.configOf("app/page.tsx")!; return [n.configOptionOf(config, "output")?.value, config.wrappers]; }, target);
  assert.deepEqual(result, ["standalone", ["withAnalyzer", "withSentry"]]);
});

test("a config function's own return is the config, not a return inside one of its methods", async () => {
  const target = withConfig(
    `module.exports = (phase) => {\n  return {\n    reactStrictMode: phase === "development",\n    async rewrites() {\n      return [{ source: "/a", destination: "/b" }];\n    },\n  };\n};\n`,
    "next.config.js",
  );
  const result = await inStep(() => { const n = next(); const config = n.configOf("app/page.tsx")!; return [config.shape, n.findConfigOptions(config).map((o) => o.key)]; }, target);
  assert.deepEqual(result, ["function", ["reactStrictMode", "rewrites"]]);
});

test("Next accepts CommonJS in .js and ESM in .mjs or .ts, and missing config is null", async () => {
  const probe = () => {
    const n = next();
    const config = n.getNextConfig(n.getAppRouterApp());
    return config?.kind === "object" ? [config.file, config.wrappers, files.read(config.file).slice(config.start, config.end)] : config;
  };
  assert.deepEqual(await inStep(probe, withConfig(`module.exports = { output: "standalone" };`, "next.config.js")),
    ["next.config.js", [], `{ output: "standalone" }`]);
  assert.deepEqual(await inStep(probe, withConfig(`export default (phase) => ({ output: "standalone" });`, "next.config.mjs")),
    ["next.config.mjs", [], `{ output: "standalone" }`]);
  assert.deepEqual(await inStep(probe, withConfig(`async function config() {
  function helper() { return { ignored: true }; }
  return pluginA(pluginB({ output: "standalone" }));
}
export { config as default };`)), ["next.config.ts", ["pluginA", "pluginB"], `{ output: "standalone" }`]);
  assert.equal(await inStep(probe, app({ "app/page.tsx": "" })), null);
  const unsupported = await inStep(probe, withConfig(`module.exports = {};`, "next.config.cjs"));
  assert.ok(unsupported && !Array.isArray(unsupported) && unsupported.kind === "unknown");
  assert.match(unsupported.unknownOptions[0]!.why, /does not support/);
});

test("config functions with multiple possible results and imported config are unknown", async () => {
  const probe = () => {
    const n = next();
    return n.getNextConfig(n.getAppRouterApp());
  };
  for (const input of [`export default phase => {
  if (phase === "dev") return { basePath: "/dev" };
  return { basePath: "/production" };
};`, `import config from "./shared"; export default config;`]) {
    const config = await inStep(probe, withConfig(input));
    assert.equal(config?.kind, "unknown");
    assert.equal(config?.start, null);
    assert.equal(config?.end, null);
    assert.match(config?.unknownOptions[0]?.why ?? "", /cannot identify a single static config object/);
  }
});

test("spread and computed options are flagged, and unrelated pageExtensions mentions are ignored", async () => {
  const target = app({
    "app/page.jsx": "",
    "app/blog/page.mdx": "",
    "next.config.ts": `import { base } from "./shared";
const unused = { pageExtensions: ["mdx"] };
export default { ...base, [process.env.KEY!]: true, poweredByHeader: Boolean(process.env.FLAG) };`,
  });
  const found = await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp();
    return [n.getAppRouterFiles(a).map(r => r.file), n.getNextConfig(a)?.unknownOptions];
  }, target);
  assert.deepEqual(found, [["app/page.jsx"], [
    { line: 3, why: "spread options are not evaluated (...base)" },
    { line: 3, why: "computed option keys are not evaluated" },
  ]]);
});

test("an imported config object with static keys: empty under every condition sets nothing; otherwise it only overrides the options it names, and sets pageExtensions only if it names it", async () => {
  const probe = () => {
    const n = next();
    const a = n.getAppRouterApp();
    return { proxy: n.getProxyFile(a), unknown: n.getNextConfig(a)?.unknownOptions, flag: a.pageExtensionsUnknown };
  };
  // the fixture: a #platform/* import whose default condition is `export default {}`.
  const empty = await inStep(probe, app({
    "app/page.tsx": "",
    "middleware.ts": "export function middleware() {}",
    "extra.config.mjs": "/** @type {import('next').NextConfig} */\nexport default {};\n",
    "next.config.mjs": `import extra from "./extra.config.mjs";\nexport default { skipTrailingSlashRedirect: true, async redirects() { return []; }, ...extra };`,
  }));
  assert.deepEqual(empty, { proxy: "middleware.ts", unknown: [], flag: null });
  const platforms = app({
    "app/page.tsx": "",
    "middleware.ts": "export function middleware() {}",
    "next.config.mjs": `import platformConfig from "#platform/next.config.mjs";\nconst config = { skipTrailingSlashRedirect: true, images: { unoptimized: true } };\nexport default { ...config, ...platformConfig };`,
  });
  const manifest = (extra: object) => JSON.stringify({ name: "web", private: true, workspaces: ["platforms/*"], dependencies: { next: "^16.0.0", react: "^19.0.0" }, ...extra });
  const conditional = await inStep(probe, {
    ...platforms,
    "package.json": manifest({ imports: { "#platform/*": { cloud: "@site/platform-cloud/*", default: "./platform-default/*" } } }),
    "platform-default/next.config.mjs": "export default {};\n",
    "platforms/cloud/package.json": JSON.stringify({ name: "@site/platform-cloud", private: true }),
    "platforms/cloud/next.config.mjs": "const config = { images: { loader: \"custom\" }, env: { A: \"1\" } };\nexport default config;\n",
  });
  // Workspace source is useful for the spread diagnostic, but isn't proof of what Node loads.
  assert.match(conditional.flag?.why ?? "", /cannot prove pageExtensions/);
  assert.deepEqual(conditional.unknown, [
    { line: 1, why: conditional.flag!.why },
    { line: 3, why: "spread options are not evaluated (...platformConfig); this spread could override earlier options: images" },
  ]);
  assert.deepEqual(conditional.proxy, { ...conditional.flag, candidates: ["middleware.ts"] });
  const setsExtensions = await inStep(probe, {
    ...platforms,
    "package.json": manifest({ imports: { "#platform/*": "./platform-default/*" } }),
    "platform-default/next.config.mjs": "export default { pageExtensions: [\"tsx\"] };\n",
  });
  assert.equal((setsExtensions.proxy as { why?: string }).why, "spread or computed option may set pageExtensions");
  const mutated = await inStep(probe, app({
    "app/page.tsx": "",
    "middleware.ts": "export function middleware() {}",
    "extra.config.mjs": "export default {};\n",
    "next.config.mjs": `import extra from "./extra.config.mjs";\nextra.pageExtensions = ["tsx"];\nexport default { ...extra };`,
  }));
  assert.equal((mutated.proxy as { why?: string }).why, "spread or computed option may set pageExtensions");
});

// A wrapper may change the inner config, even if its readable source doesn't name the option.
test("a config wrapped in a plugin: pageExtensions are unknown when the plugin's code can set them, assumed when it isn't installed", async () => {
  const probe = () => {
    const n = next();
    const a = n.getAppRouterApp();
    return { proxy: n.getProxyFile(a), unknown: a.pageExtensionsUnknown?.why ?? null, assumed: a.pageExtensionsAssumed?.why ?? null };
  };
  const pkg = (name: string, main: string, files: Record<string, string>) => ({
    [`node_modules/${name}/package.json`]: JSON.stringify({ name, version: "1.0.0", main }),
    ...Object.fromEntries(Object.entries(files).map(([path, text]) => [`node_modules/${name}/${path}`, text])),
  });
  const boundary = { "app/page.tsx": "", "middleware.page.ts": "export function middleware() {}", "middleware.ts": "export function middleware() {}" };
  const mdxSets = await inStep(probe, app({
    ...boundary,
    ...pkg("mdx-plugin", "index.js", { "index.js": `const lib = require("./lib/plugin");\nmodule.exports = lib;\n`, "lib/plugin.js": `module.exports = (options) => (config) => ({ ...config, pageExtensions: ["page.ts", "tsx"] });\n` }),
    "next.config.mjs": `import createMDX from "mdx-plugin";\nconst withMDX = createMDX({});\nexport default withMDX({ reactStrictMode: true });`,
  }));
  assert.equal(mdxSets.unknown, "withMDX (from mdx-plugin) may set pageExtensions");
  assert.equal((mdxSets.proxy as { why?: string }).why, "withMDX (from mdx-plugin) may set pageExtensions");
  const intl = await inStep(probe, app({
    "app/page.tsx": "", "middleware.ts": "export function middleware() {}",
    ...pkg("intl-plugin", "plugin.js", { "plugin.js": `module.exports = (request) => (config) => ({ ...config, env: { ...config.env, REQUEST: request } });\n` }),
    "next.config.mjs": `import createNextIntlPlugin from "intl-plugin";\nconst withNextIntl = createNextIntlPlugin("./i18n.tsx");\nexport default withNextIntl({ reactStrictMode: true });`,
  }));
  assert.equal(intl.unknown, "withNextIntl (from intl-plugin) may set pageExtensions");
  assert.deepEqual((intl.proxy as { candidates: string[] }).candidates, ["middleware.ts"]);
  const missing = await inStep(probe, app({
    "app/page.tsx": "", "middleware.ts": "export function middleware() {}",
    "next.config.mjs": `import createNextIntlPlugin from "not-installed-plugin";\nconst withNextIntl = createNextIntlPlugin();\nexport default withNextIntl({});`,
  }));
  assert.deepEqual(missing, { proxy: "middleware.ts", unknown: null, assumed: "withNextIntl (from not-installed-plugin, not installed, or a symlink the migration doesn't follow) wasn't read" });
  // Spread under a plugin: withPlugin({ ...imported }) with an empty imported object, and a plugin that sets them.
  const spreadInPlugin = await inStep(probe, app({
    ...boundary,
    ...pkg("page-plugin", "index.js", { "index.js": `export default (config) => ({ ...config, pageExtensions: ["page.ts"] });\n` }),
    "extra.mjs": "export default {};\n",
    "next.config.mjs": `import withPlugin from "page-plugin";\nimport extra from "./extra.mjs";\nexport default withPlugin({ ...extra });`,
  }));
  assert.equal(spreadInPlugin.unknown, "withPlugin (from page-plugin) may set pageExtensions");
});

// The fixture: `const withBundleAnalyzer = require('@next/bundle-analyzer')({...})` in a CommonJS next.config.js,
// exported as `cond ? withBundleAnalyzer(nextConfig) : nextConfig`. The wrapper was followed to a call of `require`,
// which has no declaration or import, so it counted as "may set pageExtensions (its code couldn't be read)", and the
// proxy wasn't wired. require("x"), require("x").default and calls of them are now read as an import of "x".
test("a plugin loaded with require() is read as an import: the fixture's bundle analyzer, its .default, and one written inline", async () => {
  const probe = () => {
    const n = next();
    const a = n.getAppRouterApp();
    return { proxy: n.getProxyFile(a), unknown: a.pageExtensionsUnknown?.why ?? null, assumed: a.pageExtensionsAssumed?.why ?? null };
  };
  const analyzer = {
    "node_modules/@next/bundle-analyzer/package.json": JSON.stringify({ name: "@next/bundle-analyzer", version: "16.4.6", main: "index.js" }),
    "node_modules/@next/bundle-analyzer/index.js": `module.exports = ({ enabled = true } = {}) => (nextConfig = {}) => ({ ...nextConfig, webpack(config) { return config; } });\n`,
  };
  const sets = {
    "node_modules/page-plugin/package.json": JSON.stringify({ name: "page-plugin", version: "1.0.0", main: "index.js" }),
    "node_modules/page-plugin/index.js": `exports.default = () => (config) => ({ ...config, pageExtensions: ["page.ts"] });\n`,
  };
  const base = { "src/app/page.tsx": "", "src/proxy.ts": "export function proxy() {}" };
  for (const config of [
    // the fixture's next.config.js, as is.
    `const withBundleAnalyzer = require('@next/bundle-analyzer')({ enabled: process.env.ANALYZE === 'true' })\n\n/** @type {import('next').NextConfig} */\nconst nextConfig = { output: 'standalone' }\n\nmodule.exports = process.env.ANALYZE === 'true' ? withBundleAnalyzer(nextConfig) : nextConfig\n`,
    `const withBundleAnalyzer = require('@next/bundle-analyzer')({ enabled: false })\nmodule.exports = withBundleAnalyzer({})\n`,
    `const createAnalyzer = require('@next/bundle-analyzer')\nconst withBundleAnalyzer = createAnalyzer({ enabled: false })\nmodule.exports = withBundleAnalyzer({})\n`,
    `module.exports = require('@next/bundle-analyzer')({ enabled: false })({})\n`,
  ]) {
    const got = await inStep(probe, app({ ...base, ...analyzer, "next.config.js": config }));
    assert.match(got.unknown ?? "", /\(from @next\/bundle-analyzer\) may set pageExtensions$/, config);
    assert.deepEqual((got.proxy as { candidates: string[] }).candidates, ["src/proxy.ts"], config);
    assert.equal(got.assumed, null, config);
  }
  const viaDefault = await inStep(probe, app({ ...base, ...sets, "next.config.js": `const withPages = require('page-plugin').default()\nmodule.exports = withPages({})\n` }));
  assert.equal(viaDefault.unknown, "withPages (from page-plugin) may set pageExtensions");
  const uninstalled = await inStep(probe, app({ ...base, "next.config.js": `const withX = require('not-installed')({})\nmodule.exports = withX({})\n` }));
  assert.deepEqual(uninstalled, { proxy: "src/proxy.ts", unknown: null, assumed: "withX (from not-installed, not installed, or a symlink the migration doesn't follow) wasn't read" });
});

test("a readable wrapper that delegates or computes a key cannot prove pageExtensions", async () => {
  const result = await inStep(() => next().getAppRouterApp().pageExtensionsUnknown, app({
    "next.config.js": 'const wrap = require("./wrapper.js"); module.exports = wrap({ pageExtensions: ["ts"] });',
    "wrapper.js": 'const key = ["page", "Extensions"].join(""); module.exports = config => ({ ...config, [key]: ["page.ts"] });',
    "app/page.tsx": "",
  }));
  assert.match(result?.why ?? "", /wrap \(from \.\/wrapper\.js\) may set pageExtensions/);
});

test("a config reference that can mutate pageExtensions makes the initializer provisional", async () => {
  const probe = () => next().getAppRouterApp().pageExtensionsUnknown;
  const start = `const config = { pageExtensions: ["tsx"] };`;
  for (const source of [
    `${start}\nexport default config;\nconfig.pageExtensions = ["page.ts"];`,
    `${start}\nconfig.pageExtensions.push("page.ts");\nexport { config as default };`,
    `${start}\nconst alias = config;\nObject.assign(alias, { pageExtensions: ["page.ts"] });\nexport default config;`,
    `${start}\nconst extra = { pageExtensions: ["page.ts"] };\nObject.assign(config, { ...extra });\nmodule.exports = config;`,
    `module.exports = { pageExtensions: ["tsx"] };\nmodule.exports["pageExtensions"].push("page.ts");`,
  ]) {
    assert.match((await inStep(probe, withConfig(source)))?.why ?? "", /config reference.*may change them/, source);
  }
  assert.equal(await inStep(probe, withConfig(`${start}\nconst alias = config;\nexport { alias as default };`)), null);
  const spread = `${start}\nconst aliases = { config }; aliases.config.pageExtensions.push("page.ts");\nexport default { ...config };`;
  assert.match((await inStep(probe, withConfig(spread)))?.why ?? "", /spread or computed option may set pageExtensions/);
});

test("dynamic pageExtensions flags provisional inventory without aborting app discovery", async () => {
  const target = withConfig(`import { base } from "./base";
export default { pageExtensions: [...base, "mdx"] };`);
  const got = await inStep(() => {
    const n = next();
    const a = n.getAppRouterApp();
    return {
      apps: n.getAppRouterApps(), routes: n.getAppRouterFiles(a).map(r => r.file),
      flag: a.pageExtensionsUnknown, config: n.getNextConfig(a), proxy: n.getProxyFile(a),
    };
  }, target);
  assert.deepEqual(got.apps, ["."]);
  assert.deepEqual(got.routes, ["app/page.tsx"]);
  assert.deepEqual(got.flag, {
    kind: "unknown", file: "next.config.ts", line: 2,
    why: "cannot determine pageExtensions statically; expected a non-empty array of strings",
  });
  assert.equal(got.config?.kind, "object");
  assert.ok(got.config?.unknownOptions.some(option => option.line === 2 && option.why.includes("pageExtensions")));
  assert.deepEqual(got.proxy, { ...got.flag, candidates: [] });
});

test("environment-conditioned literal config values are proved data, but pageExtensions still needs a literal array", async () => {
  const probe = () => {
    const n = next();
    const a = n.getAppRouterApp();
    return { proxy: n.getProxyFile(a), unknown: a.pageExtensionsUnknown?.why ?? null };
  };
  const base = {
    "proxy.test.ts": "export function proxy() {}",
    "proxy.ts": "export function proxy() {}",
  };
  const source = `const enabled = process.env.FLAG === '1'
const local = !process.env.FLAG
export default {
  env: { FLAG: enabled ? 'true' : 'false', LOCAL: local ? 'local' : 'hosted' },
  poweredByHeader: process.env.NODE_ENV !== 'production',
};`;
  // The file's own proxy.test.ts is not a convention candidate once pageExtensions are proved.
  assert.deepEqual(await inStep(probe, { ...withConfig(source, "next.config.mjs"), ...base }), { proxy: "proxy.ts", unknown: null });
  for (const [bad, reason] of [
    [`const enabled = process.env.FLAG === '1'; export default { pageExtensions: enabled ? ["page.ts"] : ["tsx"] };`, /cannot determine pageExtensions statically/],
    [`const enabled = loadFlag(); export default { env: { FLAG: enabled ? 'true' : 'false' } };`, /cannot prove pageExtensions/],
    [`let enabled = process.env.FLAG === '1'; enabled = true; export default { env: { FLAG: enabled ? 'true' : 'false' } };`, /cannot prove pageExtensions/],
    [`export default { env: { FLAG: 'a' + process.env.FLAG ? 'true' : 'false' } };`, /cannot prove pageExtensions/],
    [`export default { env: { FLAG: process.env.FLAG ? sideEffect() : 'false' } };`, /cannot prove pageExtensions/],
  ] as const) {
    assert.match((await inStep(probe, { ...withConfig(bad, "next.config.mjs"), ...base })).unknown ?? "", reason, bad);
  }
});

test("Turbopack script PostCSS configs include TS, MTS, CTS, and nested rc variants", async () => {
  for (const file of ["postcss.config.ts", "postcss.config.mts", "postcss.config.cts", ".config/postcssrc.mts", ".postcssrc"]) {
    const target = {
      "app/page.tsx": "",
      "package.json": JSON.stringify({ dependencies: { next: "^16.0.0", "@tailwindcss/postcss": "^4.1.18" } }),
      [file]: file === ".postcssrc" ? `{"plugins":{"@tailwindcss/postcss":{}}}`
        : `const config = { plugins: { "@tailwindcss/postcss": {} } } satisfies object;\nexport default config;`,
    };
    assert.equal(await inStep(() => next().getPostcssTailwind(next().getAppRouterApp()), target), "^4.1.18", file);
  }
});

test("unreadable PostCSS configs are flagged instead of falling through to another config or null", async () => {
  const probe = () => next().getPostcssTailwind(next().getAppRouterApp());
  const config = `export default { plugins: opts };`;
  for (const [file, text, reason] of [
    [".postcssrc.yaml", "plugins:\n  '@tailwindcss/postcss': {}", /JSON/],
    [".config/postcssrc.yml", "plugins:\n  '@tailwindcss/postcss': {}", /JSON/],
    [".postcssrc.mts", config, /plugin list/],
    [".postcssrc.cjs", `module.exports = loadConfig();`, /static PostCSS/],
  ] as const) {
    const found = await inStep(probe, app({
      "app/page.tsx": "", [file]: text,
      "postcss.config.ts": `export default { plugins: [] };`,
    }));
    assert.ok(found && typeof found !== "string", file);
    assert.equal(found.file, file);
    assert.match(found.why, reason);
  }
  assert.equal(await inStep(probe, app({ "app/page.tsx": "", "postcss.config.ts": `export default { plugins: { "@tailwindcss/postcss": false } };` })), null);
});
