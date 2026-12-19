import assert from "node:assert/strict";
import { test } from "node:test";
import { outputOf, LAYOUT } from "./harness.ts";

test("flags the nested bound notFound status under an async root provider", async () => {
  const page = `import { notFound as missing } from "next/navigation";
export default async function Page() { await Promise.resolve(); return missing(); }`;
  const provider = `async function Provider({children}:{children:React.ReactNode}) { await Promise.resolve(); return <>{children}</>; }
` + LAYOUT.replace("{children}</body>", "<Provider>{children}</Provider></body>");
  const files = { "app/layout.tsx": provider, "app/nested/page.tsx": page };
  const report = await outputOf(files);
  assert.ok(report.flagged.some(f => f.file === "app/nested/page.tsx" && f.line === 2 &&
    /flush 200.*404/.test(f.why)), JSON.stringify(report.flagged));
  const control = await outputOf({ ...files, "app/layout.tsx": LAYOUT });
  assert.ok(!control.flagged.some(f => f.why.startsWith("streaming notFound() status")));
});
