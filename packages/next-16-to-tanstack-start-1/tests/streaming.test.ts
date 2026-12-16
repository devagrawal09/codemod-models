import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate } from "./harness.ts";

test("loading plus an async page defers rendering and shows a recovered failure inside the shell", async () => {
  const out = await migrate({
    "app/broken/page.tsx": `export default async function Page() { await Promise.reject(new Error("unavailable")); return <p>Never</p>; }`,
    "app/broken/loading.tsx": `export default function Loading() { return <p>Waiting</p>; }`,
    "app/broken/error.tsx": `"use client"; export default function Error({ error }: { error: Error }) { return <p>{error.message}</p>; }`,
  });
  const route = out["src/routes/broken/index.tsx"]!;
  assert.match(route, /recoverRouteWork\(async \(\) =>/);
  assert.match(route, /\(\{ result: loadPage\(/);
  assert.match(route, /<Suspense fallback=\{<Pending \/>\}><Await promise=/);
  assert.match(route, /result\.ok \? result\.value\.page : <PageFailure/);
  assert.match(route, /<RouteError /);
});

test("layout metadata errors don't reject the loader when Next has an outlet boundary", async () => {
  const out = await migrate({
    "app/group/layout.tsx": `export async function generateMetadata() { throw new Error("unavailable"); } export default function Layout({ children }: { children: React.ReactNode }) { return <main>{children}</main>; }`,
    "app/group/page.tsx": `export default function Page() { return <p>Body</p>; }`,
    "app/group/error.tsx": `"use client"; export default function Error() { return <p>Error</p>; }`,
  });
  const route = out["src/routes/group/route.tsx"]!;
  assert.match(route, /recoverMetadata\(async \(\) => await \(generateMetadata/);
  assert.match(route, /layout: await createCompositeComponent/);
  assert.match(route, /<Outlet \/>/);
});
