import assert from "node:assert/strict";
import test from "node:test";
import { manifest, MIGRATION_ONLY, runFixture } from "./harness.ts";

const app = "apps/site";
const fixture = {
    "package.json": JSON.stringify({ name: "workspace", packageManager: "pnpm@10.0.0" }),
    "pnpm-workspace.yaml": "packages:\n  - apps/*\n  - modules/*\n",
    [app + "/package.json"]: manifest({ devDependencies: { cfg: "workspace:*" } }),
    "modules/cfg/package.json": JSON.stringify({ name: "cfg", version: "1.0.0", private: true }),
    "modules/cfg/next.json": JSON.stringify({ extends: "./base.json" }),
    "modules/cfg/base.json": JSON.stringify({ compilerOptions: { moduleResolution: "bundler" } }),
    [app + "/tsconfig.json"]: JSON.stringify({ extends: "cfg/next.json", compilerOptions: { paths: { "@/*": ["./*"] } } }),
    [app + "/next.config.mjs"]: `const aliases = [];
export default { async redirects() {
  const from = [...aliases];
  return from;
} };`,
    [app + "/app/[locale]/layout.tsx"]: `import { Frame } from "@/app/chrome.client";
import { Fragment } from "react";
import { notFound } from "next/navigation";
export default async function Layout({ children, params }: { children: React.ReactNode, params: Promise<{ locale: string }> }) {
  const { locale } = await params;
  if (locale === "blocked") notFound();
  return (
    <html lang={locale}>
      <Frame>
        <Fragment>{children}</Fragment>
      </Frame>
    </html>
  );
}`,
    [app + "/app/[locale]/page.tsx"]: "export default function Page() { return <h1>Greeting</h1>; }",
    [app + "/app/chrome.client.tsx"]: `"use client";
import { useId } from "react";
export function Frame({ children }: { children: React.ReactNode }): React.ReactElement {
  const id = useId();
  return <body data-frame={id}>{children}</body>;
}`,
};
const run = (files = fixture) => runFixture(files, { params: { ...MIGRATION_ONLY, app } });

test("the selected app's dynamic document root preserves an imported client body and its nested content", async () => {
  const result = await run();
  assert.equal(result.status, "succeeded", result.steps.find(step => step.error)?.error);
  assert.match(result.changes[app + "/src/routes/__root.tsx"]!, /NextToStartDocumentBody/);
  assert.match(result.changes[app + "/app/[locale]/layout.tsx"]!, /<Fragment>\{children\}<\/Fragment>/);
  assert.match(result.changes[app + "/app/[locale]/layout.tsx"]!, /locale === "blocked"\) notFound\(\)/);
  assert.equal(result.changes[app + "/app/chrome.client.tsx"], undefined);
});


test("a workspace body alias with unresolved configuration or competing targets is refused before writing", async () => {
  const { ["modules/cfg/base.json"]: _absent, ...missing } = fixture;
  for (const files of [
    missing,
    { ...fixture, [app + "/next.config.mjs"]: 'export default { typescript: { tsconfigPath: "custom.json" } };' },
    { ...fixture, [app + "/app/chrome.client.ts"]: 'export function Frame() { return null; }' },
  ]) {
    const result = await runFixture(files, { params: { ...MIGRATION_ONLY, app } });
    assert.notEqual(result.status, "succeeded");
    assert.match(result.steps.find(step => step.error)?.error ?? "", /root layout renders no <html> and <body>/);
    assert.deepEqual(result.changes, {});
  }
});
