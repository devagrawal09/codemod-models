import assert from "node:assert/strict";
import test from "node:test";
import { fixtureApp, LAYOUT, manifest, migrate, MIGRATION_ONLY, PAGE, runFixture } from "./harness.ts";

test("only workspace dependencies of the selected app influence its target versions", async () => {
  const app = "clients/site";
  const run = await runFixture({
    "package.json": JSON.stringify({ name: "root", packageManager: "pnpm@10.0.0" }),
    "pnpm-workspace.yaml": `packages:
  - "clients/*"
  - "modules/*"
catalog:
  vite: 8.5.0
`,
    "clients/site/package.json": manifest({ dependencies: { next: "16.2.0", "@local/ui": "workspace:*" } }),
    "clients/site/app/layout.tsx": LAYOUT,
    "clients/site/app/page.tsx": PAGE,
    "modules/ui/package.json": JSON.stringify({ name: "@local/ui", dependencies: { "@local/shared": "workspace:*" } }),
    "modules/shared/package.json": JSON.stringify({ name: "@local/shared", devDependencies: { vite: "catalog:" } }),
    "clients/unused/package.json": JSON.stringify({ name: "unused", dependencies: { "@tanstack/react-start": "latest", vite: "8.99.0" } }),
    "examples/unrelated/package.json": JSON.stringify({ name: "unrelated", dependencies: { "@tanstack/react-router": "latest" } }),
  }, { params: { ...MIGRATION_ONLY, app } });
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error);
  assert.equal(JSON.parse(run.changes[`${app}/package.json`]!).devDependencies.vite, "catalog:");
  assert.equal(run.changes["examples/unrelated/package.json"], undefined);
  assert.equal(run.changes["clients/unused/package.json"], undefined);
});

const documentLayout = `import { Frame as DocumentFrame } from "~/shell";
export default function Layout({ children }: { children: React.ReactNode }) {
  return <html lang="en"><DocumentFrame>{children}</DocumentFrame></html>;
}
`;
const importedLayout = {
  "tsconfig.json": JSON.stringify({ compilerOptions: { paths: { "~/*": ["./*"] } } }),
  "app/layout.tsx": documentLayout,
  "shell.tsx": `"use client";
import { useId } from "react";
export function Frame({ children }: { children: React.ReactNode }) {
  const id = useId();
  return <body data-frame={id}>{children}</body>;
}
`,
};

test("a client component that renders the body moves to the shell without copying its hooks", async () => {
  const out = await migrate(importedLayout);
  const root = out["src/routes/__root.tsx"]!;
  assert.match(root, /import \{ Frame as NextToStartDocumentBody \} from "~\/shell"/);
  assert.match(root, /<NextToStartDocumentBody>[\s\S]*<Scripts \/>[\s\S]*<\/NextToStartDocumentBody>/);
  assert.doesNotMatch(root, /<body\b|useId\(/);
  assert.doesNotMatch(out["app/layout.tsx"]!, /<html|DocumentFrame/);
  assert.equal(out["shell.tsx"], undefined);
});

test("a conditional or unresolved body is still refused before writing", async () => {
  for (const [layout, shell] of [
    [documentLayout, importedLayout["shell.tsx"].replace("return <body", "if (id) return <body")],
    [documentLayout.replace("return <html", "return <Provider><html").replace("</html>;", "</html></Provider>;"), importedLayout["shell.tsx"]],
    [documentLayout.replace("~/shell", "~/unknown"), importedLayout["shell.tsx"]],
  ]) {
    const run = await runFixture(fixtureApp({ ...importedLayout, "app/layout.tsx": layout!, "shell.tsx": shell! }));
    assert.notEqual(run.status, "succeeded");
    assert.match(run.steps.find(step => step.error)?.error ?? "", /renders no <html> and <body>/);
    assert.deepEqual(run.changes, {});
  }
});

const requireConfig = `import { createRequire as nodeRequire } from "node:module";
const require = nodeRequire(import.meta.url);
`;
const competingProxy = {
  "proxy.ts": `import { NextResponse } from "next/server";\nexport function proxy() { return NextResponse.next(); }`,
  "proxy.test.ts": `export const fixture = "not a request boundary";`,
};

test("a createRequire JSON read used by another config field does not affect convention discovery", async () => {
  const out = await migrate({
    ...competingProxy,
    "next.config.mjs": `${requireConfig}export default { env: { TEST_VERSION: require("./package.json").version } };`,
  });
  assert.match(out["src/start/rsc-requests.ts"]!, /proxy\.ts|import\(.+proxy/);
  assert.equal(out["proxy.test.ts"], undefined);
  const custom = await migrate({
    "app/layout.view.tsx": LAYOUT,
    "app/page.view.tsx": PAGE,
    "proxy.ts": competingProxy["proxy.ts"],
    "proxy.view.ts": competingProxy["proxy.ts"],
    "next.config.mjs": `${requireConfig}
const config = { pageExtensions: ["view.ts", "view.tsx"], env: { SITE: require("./package.json").name } };
export default config;
`,
  });
  assert.match(custom["src/start/rsc-requests.ts"]!, /proxy\.view\.ts/);
});

test("createRequire does not make opaque pageExtensions or a require alias safe", async () => {
  for (const value of [
    `export default { pageExtensions: require("./package.json").extensions };`,
    `const load = require; export default { ...load("./package.json") };`,
    `const config = {}; require("./setup.cjs")(config); export default config;`,
  ]) {
    const run = await runFixture(fixtureApp({ ...competingProxy, "next.config.mjs": requireConfig + value }));
    assert.notEqual(run.status, "succeeded");
    assert.match(run.steps.find(step => step.error)?.error ?? "", /cannot determine the app's request boundary/);
    assert.deepEqual(run.changes, {});
  }
});

test("a CommonJS next-intl config keeps the real plugin in the Vite build, but not at runtime", async () => {
  for (const args of ['"src/locale/settings.ts"', ""]) {
    const out = await migrate({
      "next.config.js": `const installIntl = require("next-intl/plugin");
const withIntl = installIntl(${args});
const readOrigin = key => {
  const value = process.env[key];
  return value ? new URL(value).origin : "";
};
module.exports = withIntl({ env: { PUBLIC_ORIGIN: readOrigin("PUBLIC_ORIGIN") } });
`,
      "src/locale/settings.ts": "export default null;",
      "i18n/request.ts": "export default null;",
    });
    assert.match(out["app.config.ts"]!, /import installIntl from "next-intl\/plugin"/);
    assert.ok(out["app.config.ts"]!.includes(`const withIntl = installIntl(${args})`));
    assert.match(out["app.config.ts"]!, /const readOrigin = \(key: string\) =>/);
    assert.match(out["app.runtime.config.ts"]!, /const readOrigin = \(key: string\) =>/);
    assert.doesNotMatch(out["app.runtime.config.ts"]!, /next-intl\/plugin|withIntl/);
    assert.match(out["vite.config.ts"]!, /find === "next-intl\/config"\s+\? nodePath\.resolve/);
  }
});

test("compiled ESM dependencies see the stand-in type for next/server.js too", async () => {
  const out = await migrate({
    "tsconfig.json": JSON.stringify({ compilerOptions: {} }),
    "proxy.ts": competingProxy["proxy.ts"],
  });
  const { paths } = JSON.parse(out["tsconfig.json"]!).compilerOptions;
  assert.deepEqual(paths["next/server.js"], paths["next/server"]);
  assert.deepEqual(paths["next/server.js"], ["./src/start/next/server.ts"]);
});

test("a Next-specific protection integration is not discarded from config", async () => {
  const run = await runFixture({
    ...fixtureApp(), "next.config.mjs": `import { withBotId as withProtection } from "botid/next/config";
export default withProtection({});`,
  });
  assert.notEqual(run.status, "succeeded");
  assert.match(run.steps.find(step => step.error)?.error ?? "", /next\.config\.mjs:1: BotID.*cannot preserve this protection/);
  assert.deepEqual(Object.keys(run.changes), []);

  const unrelated = await runFixture({
    ...fixtureApp(), "next.config.mjs": `// import { withBotId } from "botid/next/config"
const withBotId = "botid/next/config";
export default { env: { LABEL: withBotId } };`,
  });
  assert.equal(unrelated.status, "succeeded", unrelated.steps.find(step => step.error)?.error);
});

test("a phase config with conditional plugin reduction cannot choose between proxy endings", async () => {
  const proxy = `export function proxy() { return new Response("policy", { status: 403 }); }`;
  const run = await runFixture(fixtureApp({
    "next.config.ts": `import withExtensions from "./extensions";
const plugins = [];
if (process.env.CUSTOM_ROUTES === "1") plugins.push(withExtensions);
const config = () => ({});
export default (phase) => plugins.reduce((out, plugin) => plugin(out), config(phase));`,
    "extensions.ts": `export default (config) => ({ ...config, pageExtensions: ["test.ts", "tsx"] });`,
    "proxy.ts": proxy,
    "proxy.test.ts": proxy,
  }));
  assert.notEqual(run.status, "succeeded");
  assert.match(run.steps.find(step => step.error)?.error ?? "", /proxy\.test\.ts, proxy\.ts: cannot determine the app's request boundary/);
  assert.deepEqual(Object.keys(run.changes), []);
});

test("a phase config with proved literal pageExtensions selects only the active proxy", async () => {
  const run = await runFixture(fixtureApp({
    "app/layout.tsx": null as never,
    "app/page.tsx": null as never,
    "app/layout.view.tsx": LAYOUT,
    "app/page.view.tsx": PAGE,
    "next.config.ts": `export default (_phase: string) => ({ pageExtensions: ["view.ts", "view.tsx"] });`,
    "proxy.view.ts": `export function proxy() { return new Response("active", { status: 403 }); }`,
    "proxy.test.ts": `export function proxy() { return new Response("inactive"); }`,
  }));
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error);
  assert.equal(run.changes["proxy.test.ts"], undefined);
  const entry = run.changes["src/start/rsc-requests.ts"] ?? "";
  assert.match(entry, /export \* as proxyModule from "\.\.\/\.\.\/proxy\.view\.ts";/);
  assert.doesNotMatch(entry, /proxy\.test\.ts/);
});

test("env-conditioned literal config values prove conventions; env-selected pageExtensions and unproved conditions still stop", async () => {
  const proxy = `export function proxy() { return new Response("active", { status: 403 }); }`;
  const source = `const enabled = process.env.FLAG === "1"
export default {
  env: { FLAG: enabled ? "true" : "false" },
  poweredByHeader: process.env.NODE_ENV !== "production",
};`;
  const ok = await runFixture(fixtureApp({
    "next.config.mjs": source,
    "proxy.ts": proxy,
    "proxy.test.ts": proxy,
  }));
  assert.equal(ok.status, "succeeded", ok.steps.find(step => step.error)?.error);
  assert.equal(ok.changes["proxy.test.ts"], undefined);
  assert.match(ok.changes["src/start/rsc-requests.ts"] ?? "", /proxy\.ts/);
  assert.match(ok.changes["app.config.ts"] ?? "", /FLAG:\s*enabled \? "true" : "false"/);

  for (const [bad, why] of [
    [`const enabled = process.env.FLAG === "1"; export default { pageExtensions: enabled ? ["page.ts"] : ["tsx"] };`, /cannot determine pageExtensions statically/],
    [`const enabled = sideEffect(); export default { env: { FLAG: enabled ? "true" : "false" } };`, /cannot prove pageExtensions/],
  ] as const) {
    const refused = await runFixture(fixtureApp({
      "next.config.mjs": bad,
      "proxy.ts": proxy,
      "proxy.test.ts": proxy,
    }));
    assert.notEqual(refused.status, "succeeded", bad);
    assert.match(refused.steps.find(step => step.error)?.error ?? refused.error ?? "", why, bad);
    assert.deepEqual(Object.keys(refused.changes), [], bad);
  }
});
