import assert from "node:assert/strict";
import { test } from "node:test";
import { manifest, outputOf } from "./harness.ts";

test("flags where loader failures may replace a streamed shell", async () => {
  const { flagged } = await outputOf({
    "app/child/page.tsx": `export default async function Page() { await Promise.reject(new Error("service unavailable")); return <main>child</main>; }`,
    "app/child/loading.tsx": `export default function Loading() { return <p>Loading…</p>; }`,
    "app/other/page.tsx": `export default function Other() { return <p>unrelated</p>; }`,
  });
  assert.ok(flagged.some((f) => f.file === "app/child/page.tsx" && /streamed a 200/.test(f.why)));
  assert.ok(!flagged.some((f) => f.file === "app/other/page.tsx" && /streamed a 200/.test(f.why)));
});

test("reports a React 18 to 19 types upgrade with the nullable-ref remediation", async () => {
  const { flagged } = await outputOf({ "package.json": manifest({ devDependencies: { "@types/react": "^18" } }) });
  assert.ok(flagged.some((f) => f.file === "package.json" && f.why.includes("RefObject<T | null>")));
});
