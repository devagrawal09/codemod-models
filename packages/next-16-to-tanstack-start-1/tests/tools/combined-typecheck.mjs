// The generated routes under the app's own strict typecheck, with the router's real types and the route tree the
// router generator writes (the fast suite checks the stand-ins against stubs, and no route file).
//   node tests/tools/combined-typecheck.mjs [dir]
//
// The app combines what separate fixtures cover one at a time, in one route file: a layout that guards
// (redirect() and notFound()), takes a parallel route slot holding an intercepting route with a loading file,
// and has pages below it with static metadata, one of which ends in notFound(). 0.1.1's first candidate wrote a
// route for that layout whose type TypeScript couldn't infer (TS7022 on Route): each piece typechecked alone.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, resolve } from "node:path";
import { migrateFixture, run } from "./built-fixture.mjs";

const dir = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(resolve(tmpdir(), "next-to-start-combined-types-"));
assert.ok(!existsSync(resolve(dir, "src/start/migration.json")), "use a fresh fixture directory");

const children = "{ children }: { children: React.ReactNode }";
const files = {
  "package.json": JSON.stringify({
    name: "combined-typecheck", private: true, type: "module",
    dependencies: { next: "16.4.6", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/react-dom": "^19.2.0", "@types/node": "^24.0.0" },
  }),
  "tsconfig.json": JSON.stringify({
    compilerOptions: {
      target: "ES2022", lib: ["dom", "dom.iterable", "esnext"], module: "esnext", moduleResolution: "bundler",
      jsx: "preserve", strict: true, noImplicitAny: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true,
      noEmit: true, skipLibCheck: true, esModuleInterop: true, isolatedModules: true, resolveJsonModule: true,
      plugins: [{ name: "next" }],
    },
    include: ["next-env.d.ts", "**/*.ts", "**/*.tsx", ".next/types/**/*.ts"],
    exclude: ["node_modules"],
  }),
  "lib/session.ts": 'export async function session(): Promise<{ user: string; enabled: boolean } | null> {\n  return Promise.resolve({ user: "a", enabled: true });\n}\n',
  "app/layout.tsx": `export const metadata = { title: { default: "Site", template: "%s | Site" } };
export default function Root(${children}) {
  return <html lang="en"><body>{children}</body></html>;
}
`,
  "app/not-found.tsx": "export default function Missing() {\n  return <p>missing</p>;\n}\n",
  "app/login/page.tsx": "export default function Login() {\n  return <p>login</p>;\n}\n",
  // The guarded layout that takes the slot.
  "app/(area)/layout.tsx": `import { notFound, redirect } from "next/navigation";
import { session } from "../../lib/session";
export default async function Area({ children, modal }: { children: React.ReactNode; modal: React.ReactNode }) {
  const current = await session();
  if (!current) redirect("/login");
  if (!current.enabled) notFound();
  return <section>{children}{modal}</section>;
}
`,
  "app/(area)/@modal/default.tsx": "export default function Default() {\n  return null;\n}\n",
  "app/(area)/@modal/layout.tsx": `"use client";
export default function ModalLayout(${children}) {
  return <div role="dialog">{children}</div>;
}
`,
  "app/(area)/@modal/(.)items/new/loading.tsx": "export default function Loading() {\n  return <p>loading</p>;\n}\n",
  "app/(area)/@modal/(.)items/new/page.tsx": "export default async function NewItemDialog() {\n  await Promise.resolve();\n  return <p>new item, in the dialog</p>;\n}\n",
  "app/(area)/items/page.tsx": `import Link from "next/link";
export const metadata = { title: "Items" };
export default function Items() {
  return <Link href="/items/new">New item</Link>;
}
`,
  "app/(area)/items/new/page.tsx": `export const metadata = { title: "New item" };
export default function NewItem() {
  return <p>new item, as a page</p>;
}
`,
  // A page with its own title that ends in notFound().
  "app/(area)/items/[id]/page.tsx": `import { notFound } from "next/navigation";
export const metadata = { title: "Item" };
export default async function Item({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (id === "missing") notFound();
  return <p>item {id}</p>;
}
`,
  // A second guarded layout below the first, with dynamic metadata and a not-found of its own.
  "app/(area)/teams/[team]/layout.tsx": `import { notFound } from "next/navigation";
export async function generateMetadata({ params }: { params: Promise<{ team: string }> }) {
  return { title: { default: (await params).team, template: "%s | Team" } };
}
export default async function Team({ children, params }: { children: React.ReactNode; params: Promise<{ team: string }> }) {
  if ((await params).team === "missing") notFound();
  return <div>{children}</div>;
}
`,
  "app/(area)/teams/[team]/not-found.tsx": "export default function TeamMissing() {\n  return <p>no such team</p>;\n}\n",
  "app/(area)/teams/[team]/page.tsx": `export const metadata = { title: "Overview" };
export default function Overview() {
  return <p>overview</p>;
}
`,
};

try {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(resolve(dir, path)), { recursive: true });
    writeFileSync(resolve(dir, path), text);
  }
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  migrateFixture(dir);
  run(dir, process.execPath, ["node_modules/@tanstack/router-cli/bin/tsr.cjs", "generate"]);
  const tsc = spawnSync(process.execPath, ["node_modules/typescript/bin/tsc", "--noEmit", "--pretty", "false"], { cwd: dir, encoding: "utf8" });
  const errors = (tsc.stdout + tsc.stderr).split("\n").filter((line) => /error TS\d+/.test(line));
  assert.deepEqual(errors, [], "the migrated app's own typecheck");
  assert.equal(tsc.status, 0, tsc.stdout + tsc.stderr);
  console.log("Combined typecheck: the generated routes typecheck with the router's types");
} finally {
  if (!process.argv[2]) rmSync(dir, { recursive: true, force: true });
}
