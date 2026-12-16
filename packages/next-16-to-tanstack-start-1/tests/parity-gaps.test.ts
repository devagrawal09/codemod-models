import assert from "node:assert/strict";
import { test } from "node:test";
import { manifest, outputOf } from "./harness.ts";

test("limits streamed shell flags to routes with a known boundary and blocking work", async () => {
  const { flagged } = await outputOf({
    "app/child/page.tsx": `export async function generateMetadata() { return { title: "Child" }; } export default async function Page() { await Promise.reject(new Error("service unavailable")); return <main>child</main>; }`,
    "app/child/loading.tsx": `export default function Loading() { return <p>Loading…</p>; }`,
    "app/other/page.tsx": `export async function generateMetadata() { return { title: "Other" }; } export default function Other() { return <p>unrelated</p>; }`,
    "app/deferred/page.tsx": `export default async function Deferred() { await Promise.resolve(); return <p>deferred</p>; }`,
    "app/deferred/loading.tsx": `export default function Loading() { return <p>Loading…</p>; }`,
  });
  const shellFlags = flagged.filter((f) => /without flushing as early as Next\.js/.test(f.why));
  assert.deepEqual(shellFlags.map((f) => f.file), ["app/child/page.tsx"]);
});

test("reports a React 18 to 19 types upgrade with the nullable-ref remediation", async () => {
  const { flagged } = await outputOf({ "package.json": manifest({ devDependencies: { "@types/react": "^18" } }) });
  assert.ok(flagged.some((f) => f.file === "package.json" && f.why.includes("RefObject<T | null>")));
});
