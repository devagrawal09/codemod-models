import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { runWorkflow } from "codemod/testing";
import { LAYOUT, MIGRATION_ONLY, manifest, migrate, outputOf, PAGE } from "./harness.ts";

test("boundary imports check conditional exports and flag unverified packages", async () => {
  const app = {
    ".gitignore": "node_modules/\n",
    "app/intl/page.tsx": `export default () => <h1>Intl</h1>`,
    "app/intl/not-found.tsx": `import { getLocale } from "next-intl/server"; export default function Missing() { return <p>{getLocale.name}</p>; }`,
    "node_modules/.pnpm/next-intl@4.16.3/node_modules/next-intl/package.json": JSON.stringify({
      name: "next-intl", exports: { "./server": { "react-server": "./server.js", default: "./browser.js" } },
    }),
    "app/database/page.tsx": `export default () => <h1>Database</h1>`,
    "app/database/not-found.tsx": `import { PrismaClient } from "@prisma/client"; export default function Missing() { return <p>{PrismaClient.name}</p>; }`,
    "app/unknown/page.tsx": `export default () => <h1>Unknown</h1>`,
    "app/unknown/not-found.tsx": `import "mystery-ui"; import type { Type } from "ignore-types"; import { useState } from "react"; export default function Missing() { return <p>{useState.name}</p>; }`,
  };
  const out = await migrate(app);
  for (const path of ["intl", "database"])
    assert.doesNotMatch(out[`src/routes/${path}/index.tsx`]!, /notFoundComponent/, path);
  assert.match(out["src/routes/unknown/index.tsx"]!, /notFoundComponent/);
  const { flagged } = await outputOf(app);
  for (const [file, specifier] of [
    ["app/intl/not-found.tsx", "next-intl/server"],
    ["app/database/not-found.tsx", "@prisma/client"],
  ]) {
    assert.ok(flagged.some(flag => flag.file === file && flag.why.includes(`${specifier} (server-only)`)), specifier);
  }
  const unknown = flagged.filter(flag => flag.why.includes("unverified package import in a browser boundary"));
  assert.equal(unknown.length, 1);
  assert.match(unknown[0]!.why, /mystery-ui/);
});

const data = {
  "app/data/page.tsx": `export default () => <h1>Data</h1>`,
  "app/data/not-found.tsx": `import { Show } from "./show"; export default function Missing() { return <Show />; }`,
  "app/data/show.tsx": `import "shared"; export const Show = () => <p>Data</p>;`,
  "package.json": manifest({ dependencies: { next: "16.2.0", shared: "1.0.0" } }),
};

const lockfile = JSON.stringify({
  lockfileVersion: 3,
  packages: {
    "": { name: "app", dependencies: { next: "16.2.0", shared: "1.0.0" } },
    "node_modules/shared": { version: "1.0.0", dependencies: { "data-server": "1.0.0" } },
    "node_modules/data-server": { version: "1.0.0", dependencies: { "server-only": "0.0.1" } },
    "node_modules/server-only": { version: "0.0.1" },
  },
});

async function gitFixture(files: Record<string, string>, app?: string) {
  const target = mkdtempSync(join(tmpdir(), "boundary-lockfile-"));
  try {
    execFileSync("git", ["init", "-q", "--template=", target]);
    for (const [path, text] of Object.entries({ "app/layout.tsx": LAYOUT, "app/page.tsx": PAGE, ...data, ...files })) {
      const dest = join(target, path);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, text);
    }
    const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
    return await runWorkflow(workflow, { host: "quickjs", params: { ...MIGRATION_ONLY, ...(app ? { app } : {}) }, target });
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
}

async function lockfileFixture(files: Record<string, string>) {
  const run = await gitFixture(files);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? undefined);
  const { flagged } = run.output as Awaited<ReturnType<typeof outputOf>>;
  return { changes: run.changes, flagged };
}

for (const [name, path, ignored, text] of [
  ["visible npm v3 lockfile", "package-lock.json", false, lockfile],
  ["Git-ignored npm v3 lockfile", "package-lock.json", true, lockfile],
  ["Git-ignored npm v1 shrinkwrap", "npm-shrinkwrap.json", true, JSON.stringify({
    lockfileVersion: 1,
    dependencies: {
      shared: { version: "1.0.0", requires: { "data-server": "1.0.0" }, dependencies: {
        "data-server": { version: "1.0.0", requires: { "server-only": "0.0.1" } },
      } },
    },
  })],
] as const) {
  test(`boundary imports follow the server-only closure in a ${name}`, async () => {
    const { changes, flagged } = await lockfileFixture({
      ".gitignore": `!/package.json\n${ignored ? "" : "!"}/${path}\n`,
      [path]: text,
    });
    assert.doesNotMatch(changes["src/routes/data/index.tsx"]!, /notFoundComponent/);
    assert.ok(flagged.some(flag => flag.file === "app/data/not-found.tsx" && flag.why.includes("shared (server-only)")));
    const graphGap = flagged.find(flag => flag.file === path);
    if (ignored) {
      assert.match(graphGap?.why ?? "", /installed Next\.js version and packages declaring Next\.js as a peer/);
      assert.doesNotMatch(graphGap!.why, /server-only/);
    } else assert.equal(graphGap, undefined);
  });
}

for (const [path, text] of [
  ["pnpm-lock.yaml", "lockfileVersion: '9.0'\n"],
  ["yarn.lock", "__metadata:\n  version: 8\n  cacheKey: 10c0\n"],
  ["bun.lock", JSON.stringify({ lockfileVersion: 1, workspaces: { "": { name: "app" } }, packages: {} })],
] as const) {
  test(`Git-ignored ${path} reports incomplete browser-boundary and Next peer checks`, async () => {
    const { changes, flagged } = await lockfileFixture({
      ".gitignore": `!/package.json\n/${path}\n`,
      [path]: text,
    });
    const lockfileFlags = flagged.filter(flag => flag.file === path);
    assert.equal(lockfileFlags.length, 1);
    assert.match(lockfileFlags[0]!.why, /server-only transitive dependencies.*could not be fully checked/);
    assert.match(lockfileFlags[0]!.why, /packages declaring Next\.js as a peer.*could not be fully checked/);
    assert.match(changes["src/routes/data/index.tsx"]!, /notFoundComponent/);
    assert.ok(flagged.some(flag => flag.file === "app/data/show.tsx" && flag.why.includes("unverified package import")));
  });
}

test("reports an ignored lockfile even when no browser-boundary import needs it", async () => {
  const { flagged } = await lockfileFixture({
    ".gitignore": "!/package.json\n/pnpm-lock.yaml\n",
    "pnpm-lock.yaml": "lockfileVersion: '9.0'\n",
    "app/data/not-found.tsx": `export default function Missing() { return <p>Not here</p>; }`,
  });
  assert.ok(flagged.some(flag => flag.file === "pnpm-lock.yaml" && flag.why.includes("packages declaring Next.js as a peer")));
});

test("reports an ignored workspace package even when the selected app is visible", async () => {
  const { flagged } = await lockfileFixture({
    ".gitignore": "!/package.json\n/packages/shared/\n",
    "package.json": manifest({ workspaces: ["packages/*"] }),
    "packages/shared/package.json": JSON.stringify({ name: "shared", version: "1.0.0" }),
  });
  assert.ok(flagged.some(flag => flag.file === "packages/shared/package.json" && /dependency inventory omitted/.test(flag.why)));
});

for (const dir of [".", "packages/site"]) {
  test(`stops with a diagnostic before writes when the required manifest in ${dir} is ignored`, async () => {
    const path = dir === "." ? "package.json" : `${dir}/package.json`;
    const run = await gitFixture({
      ".gitignore": `!/*.json\n/${path}\n`,
      ...(dir === "." ? {} : {
        "package.json": manifest({ dependencies: {}, workspaces: ["packages/*"] }),
        [path]: manifest(),
        [`${dir}/app/page.tsx`]: PAGE,
      }),
    }, dir);
    assert.equal(run.status, "failed");
    const error = run.steps.find(step => step.error)?.error ?? run.error ?? "";
    assert.ok(error.includes(`${path}: dependency inventory omitted`), error);
    assert.deepEqual(Object.keys(run.changes), []);
  });
}

for (const reason of ["missing", "unreadable"] as const) {
  test(`a ${reason} lockfile leaves the boundary package unverified`, async () => {
    const { flagged } = await lockfileFixture({
      ".gitignore": "!/package.json\n/package-lock.json\n",
      ...(reason === "unreadable" ? { "package-lock.json": "not JSON" } : {}),
    });
    assert.ok(flagged.some(flag => flag.file === "app/data/show.tsx" && flag.why.includes("unverified package import")));
    assert.ok(flagged.some(flag => flag.file === (reason === "missing" ? "package.json" : "package-lock.json") &&
      flag.why.includes("server-only") && flag.why.includes(reason)));
  });
}
