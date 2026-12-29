import assert from "node:assert/strict";
import { test } from "node:test";
import { migrate } from "./harness.ts";
import { checkFlightRows } from "../stand-ins/flight-rows.ts";

test("loading plus an async page defers rendering and shows a recovered failure inside the shell", async () => {
  const out = await migrate({
    "app/broken/page.tsx": `export default async function Page() { await Promise.reject(new Error("unavailable")); return <p>Never</p>; }`,
    "app/broken/loading.tsx": `export default function Loading() { return <p>Waiting</p>; }`,
    "app/broken/error.tsx": `"use client"; export default function Error({ error }: { error: Error }) { return <p>{error.message}</p>; }`,
  });
  const route = out["src/routes/broken/index.tsx"]!;
  assert.match(route, /recoverRouteWork\(async \(\) =>/);
  assert.match(route, /recoverRouteWork\(async \(\) => \{[\s\S]*await finishBlockingFlight\(\(\) => renderServerComponent\(/);
  assert.match(route, /\(\{ result: loadPage\(/);
  assert.match(route, /<Suspense fallback=\{<Pending \/>\}><Await promise=/);
  assert.match(route, /if \(result\.ok === false\) return <DeferredRouteResult/);
  assert.match(route, /createElement\(RouteError, props\)/);
});

test("layout metadata carries an explicit failure rather than dropping it, with no same-segment error UI", async () => {
  const out = await migrate({
    "app/group/layout.tsx": `export async function generateMetadata() { throw new Error("unavailable"); } export default function Layout({ children }: { children: React.ReactNode }) { return <main>{children}</main>; }`,
    "app/group/page.tsx": `export default function Page() { return <p>Body</p>; }`,
    "app/group/error.tsx": `"use client"; export default function Error() { return <p>Error</p>; }`,
  });
  const route = out["src/routes/group/route.tsx"]!;
  assert.match(route, /readRouteMetadata\(async \(\) => await \(generateMetadata/);
  assert.match(route, /metadataFailure: metadataResult.ok === false \? metadataResult.failure : undefined/);
  assert.match(route, /layout: await finishBlockingFlight\(\(\) => createCompositeComponent/);
  assert.match(route, /<Outlet \/>/);
  assert.match(route, /<PageFailure digest=\{data.metadataFailure.digest\}/);
  assert.doesNotMatch(route, /import RouteError/);
});

const splitFlight = (contents: string) => new ReadableStream<Uint8Array>({
  start(controller) {
    for (const byte of new TextEncoder().encode(contents)) controller.enqueue(Uint8Array.of(byte));
    controller.close();
  },
});

test("a Flight drain checks encoded errors across chunks but not error-like text inside a length row", async () => {
  const text = '中文\n1:E{"digest":"not a real error"}\n';
  const prefix = `0:{"title":"$1"}\n1:T${new TextEncoder().encode(text).length.toString(16)},${text}`;
  await checkFlightRows(splitFlight(prefix));
  await assert.rejects(checkFlightRows(splitFlight(`${prefix}2:E{"digest":"real;重定向"}\n`)), { digest: "real;重定向" });
});

test("a Flight drain falls back on unsupported rows, warns once without payloads, and preserves stream failures", async (t) => {
  const warn = t.mock.method(console, "warn", () => {});
  for (const protocol of [
    '0:{}\n1:Q20,\n2:E{"digest":"private fixture text"}\n',
    '0:f20,\n2:E{"digest":"private fixture text"}\n',
    "0:Tg,",
    "0:T,",
    "0:Tffffff000000ffffff,",
    "0:Tf,short",
    "0:Eprivate fixture text\n",
    "0:E{}\n1:E{",
    "0",
  ]) {
    const stream = splitFlight(protocol);
    await checkFlightRows(stream);
    assert.equal(stream.locked, false);
  }
  assert.equal(warn.mock.callCount(), 1);
  assert.doesNotMatch(String(warn.mock.calls[0]?.arguments[0]), /private fixture text/);
  const error = new Error("replay read failed");
  const stream = new ReadableStream<Uint8Array>({ start(controller) { controller.error(error); } });
  await assert.rejects(checkFlightRows(stream), (thrown) => thrown === error);
});

test("error-only pages use the blocking loader, not an HTTP-200 recovery result", async () => {
  const out = await migrate({
    "app/error.tsx": `"use client"; export default function Error() { return <p>Error</p>; }`,
    "app/child/page.tsx": `export default async function Page() { throw new Error("unavailable"); }`,
  });
  const route = out["src/routes/child/index.tsx"]!;
  assert.match(route, /blockingRouteWork\(async \(\) => \{[\s\S]*await finishBlockingFlight\(\(\) => renderServerComponent\(/);
  assert.doesNotMatch(route, /recoverRouteWork|Await promise/);
});

test("only a proven outlet Suspense can defer across a layout without loading.tsx", async () => {
  const throwing = `export default async function Page() { throw new Error("unavailable"); }`;
  const out = await migrate({
    "app/covered/layout.tsx": `import { Suspense } from "react"; export default function Layout({ children }) { return <Suspense><main>{children}</main></Suspense>; }`,
    "app/covered/child/page.tsx": throwing,
    "app/sibling/layout.tsx": `import { Suspense } from "react"; export default function Layout({ children }) { return <main><Suspense><p>Progress</p></Suspense>{children}</main>; }`,
    "app/sibling/child/page.tsx": throwing,
  });
  const covered = out["src/routes/covered/child/index.tsx"]!;
  assert.match(covered, /return <Await promise=/);
  assert.doesNotMatch(covered, /<Suspense fallback=/);
  assert.match(out["src/routes/sibling/child/index.tsx"]!, /return blockingRouteWork/);
});

test("a deferred layout streams on first load but client retries cannot reuse a redirect or missing result", async () => {
  const out = await migrate({
    "app/loading.tsx": `export default function Loading() { return <p>Waiting</p>; }`,
    "app/account/layout.tsx": `import { check } from '../check'; export default async function Layout({ children }) { await check(); return <main>{children}</main>; }`,
    "app/check.ts": `import { redirect } from 'next/navigation'; export function check() { redirect('/login'); }`,
    "app/account/page.tsx": `export default function Page() { return <p>Account</p>; }`,
  });
  const route = out["src/routes/account/route.tsx"]!;
  assert.match(route, /deferredLayout\(\{ result: loadLayout\(/);
  assert.match(route, /<Await promise=/);
});
