import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { chmodSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LAYOUT, MIGRATION_ONLY, manifest, migrate, outputOf, PAGE, runWorkflow } from "./harness.ts";

test("boundary imports check conditional exports and flag unverified packages", async () => {
  const app = {
    ".gitignore": "node_modules/\n",
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": { name: "app" } } }),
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

// A package with a `react-server` export condition gives Server Components another entry than the browser. That
// only matters where a Server Component imports it: a Client Component module's import is already bundled for the
// browser by Next.js. Dropping the loading file for it made the page block, so an error on it became a 500 with
// Start's own error screen where Next.js had already sent 200 and the loading UI.
test("a react-server export condition, or a package that isn't installed, only counts when a Server Component module imports it", async () => {
  const conditional = JSON.stringify({ name: "form-kit", exports: { ".": { "react-server": "./server.js", default: "./browser.js" } } });
  const page = (name: string) => `export default async function Page() { await Promise.resolve(); return <h1>${name}</h1>; }`;
  const app = {
    ".gitignore": "node_modules/\n",
    "package-lock.json": JSON.stringify({ lockfileVersion: 3, packages: { "": { name: "app" } } }),
    "node_modules/form-kit/package.json": conditional,
    // Through a Client Component module, and one more module below it: kept.
    "app/client/page.tsx": page("Client"),
    "app/client/loading.tsx": `import { Fields } from "./fields"; export default function Loading() { return <Fields />; }`,
    "app/client/fields.tsx": `"use client";\nimport { useKit } from "./kit"; export function Fields() { return <p>{useKit.name}</p>; }`,
    "app/client/kit.ts": `export { useKit } from "form-kit"; export * from "mystery-kit"; import "mystery-styles";`,
    // Straight from the loading file, a Server Component: not kept.
    "app/server/page.tsx": page("Server"),
    "app/server/loading.tsx": `import "mystery-server"; import { useKit } from "form-kit"; export default function Loading() { return <p>{useKit.name}</p>; }`,
    // A module both a Client Component and the loading file import: not kept.
    "app/both/page.tsx": page("Both"),
    "app/both/loading.tsx": `import { Fields } from "./fields"; import { useKit } from "./kit"; export default function Loading() { return <Fields name={useKit.name} />; }`,
    "app/both/fields.tsx": `"use client";\nimport { useKit } from "./kit"; export function Fields({ name }: { name: string }) { return <p>{name}{useKit.name}</p>; }`,
    "app/both/kit.ts": `export { useKit } from "form-kit";`,
  };
  const out = await migrate(app);
  assert.match(out["src/routes/client/index.tsx"]!, /pendingComponent/);
  assert.doesNotMatch(out["src/routes/server/index.tsx"]!, /pendingComponent/);
  assert.doesNotMatch(out["src/routes/both/index.tsx"]!, /pendingComponent/);
  const { flagged } = await outputOf(app);
  const dropped = flagged.filter(flag => flag.why.includes("form-kit (server-only)")).map(flag => flag.file).sort();
  assert.deepEqual(dropped, ["app/both/loading.tsx", "app/server/loading.tsx"]);
  // Packages that aren't installed: one a Client Component module imports needs no review (it is in Next.js's
  // browser bundle already), so the only flag is for the one the loading file itself imports. After an install,
  // a real app once got one such flag for every import line of every client component under a loading file.
  const unverified = flagged.filter(flag => flag.why.includes("unverified package import in a browser boundary")).map(flag => flag.why);
  assert.equal(unverified.length, 1, JSON.stringify(unverified));
  assert.match(unverified[0]!, /mystery-server/);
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

async function gitFixture(files: Record<string, string>, app?: string, unreadable?: string) {
  const target = mkdtempSync(join(tmpdir(), "boundary-lockfile-"));
  try {
    execFileSync("git", ["init", "-q", "--template=", target]);
    for (const [path, text] of Object.entries({ "app/layout.tsx": LAYOUT, "app/page.tsx": PAGE, ...data, ...files })) {
      const dest = join(target, path);
      mkdirSync(dirname(dest), { recursive: true });
      writeFileSync(dest, text);
    }
    const workflow = fileURLToPath(new URL("../workflow.ts", import.meta.url));
    if (unreadable) {
      // codemod/testing copies the tree first, which fails before the workflow starts.
      chmodSync(join(target, unreadable), 0);
      const cli = process.env.CODEMOD_BINARY ?? fileURLToPath(new URL("../../../node_modules/.bin/codemod", import.meta.url));
      const cliHome = mkdtempSync(join(tmpdir(), "boundary-cli-home-"));
      let stdout: string;
      try {
        stdout = execFileSync(cli, [
          "workflow", "run", "-w", dirname(workflow), "-t", target, "--param", "install=false", "--param", "finalize=false",
          "--allow-dirty", "--no-interactive", "--disable-analytics", "--format", "jsonl",
        ], {
          // The workflow's JSONL includes generated source. Node's 1 MiB
          // default can truncate it before the boundary assertion runs.
          encoding: "utf8", maxBuffer: 8 * 1024 * 1024,
          env: { ...process.env, HOME: cliHome, XDG_CONFIG_HOME: join(cliHome, "config"),
            XDG_DATA_HOME: join(cliHome, "data"), XDG_CACHE_HOME: join(cliHome, "cache") },
        });
      } finally {
        rmSync(cliHome, { recursive: true, force: true });
      }
      const finished = stdout.trim().split("\n").map(line => JSON.parse(line)).find(event => event.event === "run_finished");
      assert.ok(finished?.output, stdout);
      const route = "src/routes/data/index.tsx";
      return { status: "succeeded", steps: [], error: undefined,
        changes: { [route]: readFileSync(join(target, route), "utf8") }, output: finished.output };
    }
    return await runWorkflow(workflow, { host: "quickjs", params: { ...MIGRATION_ONLY, ...(app ? { app } : {}) }, target });
  } finally {
    rmSync(target, { recursive: true, force: true });
  }
}

async function lockfileFixture(files: Record<string, string>, unreadable?: string) {
  const run = await gitFixture(files, undefined, unreadable);
  assert.equal(run.status, "succeeded", run.steps.find(step => step.error)?.error ?? run.error ?? undefined);
  const { flagged, summary } = run.output as Awaited<ReturnType<typeof outputOf>>;
  return { changes: run.changes, flagged, summary };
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
  ["pnpm-lock.yaml", `lockfileVersion: '9.0'
packages:
  shared@1.0.0: {}
  server-only@0.0.1: {}
snapshots:
  shared@1.0.0:
    dependencies:
      server-only: 0.0.1
  server-only@0.0.1: {}
`],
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
    assert.doesNotMatch(changes["src/routes/data/index.tsx"]!, /notFoundComponent|app\/data\/not-found/);
    assert.ok(flagged.some(flag => flag.file === "app/data/not-found.tsx" &&
      flag.why.includes(`kept Start's default not-found boundary because ${path} couldn't be read`) &&
      flag.why.includes("rerun")));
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

for (const [reason, text] of [
  ["missing", null], ["malformed JSON", "not JSON"],
  ["missing package table", '{"lockfileVersion":3}'], ["unreadable", lockfile],
] as const) {
  test(`keeps the default boundaries when the lockfile is ${reason}`, { skip: reason === "unreadable" && process.getuid?.() === 0 }, async () => {
    const { changes, flagged, summary } = await lockfileFixture({
      ".gitignore": "!/package.json\n!/package-lock.json\n",
      ...(text === null ? {} : { "package-lock.json": text }),
      "app/data/error.tsx": `"use client"; import "shared"; export default () => <p>Error</p>;`,
      "app/data/loading.tsx": `import "shared"; export default () => <p>Loading</p>;`,
    }, reason === "unreadable" ? "package-lock.json" : undefined);
    assert.doesNotMatch(changes["src/routes/data/index.tsx"]!, /notFoundComponent|pendingComponent|errorComponent|app\/data\/(?:not-found|loading|error)/);
    for (const kind of ["not-found", "loading", "error"])
      assert.ok(flagged.some(flag => flag.file === `app/data/${kind}.tsx` &&
        flag.why.includes(`kept Start's default ${kind} boundary because ${text === null ? "a root lockfile is missing" : "package-lock.json couldn't be read"}`)), JSON.stringify(flagged));
    const lines = summary.split("\n");
    assert.match(lines[0]!, /^Report: /);
    assert.match(lines.find(line => line.startsWith("Moved ")) ?? "", /1 safety check couldn't complete/);
  });
}

test("retains the boundary when the installed dependency closes the scan without a lockfile", async () => {
  const { changes, flagged, summary } = await lockfileFixture({
    "node_modules/shared/package.json": JSON.stringify({ name: "shared" }),
  });
  assert.match(changes["src/routes/data/index.tsx"]!, /notFoundComponent/);
  assert.ok(!flagged.some(flag => flag.why.includes("root lockfile missing")));
  assert.doesNotMatch(summary, /safety check.*couldn't complete/);
});
