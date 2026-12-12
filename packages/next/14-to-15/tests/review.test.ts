import { test } from "node:test";
import assert from "node:assert/strict";
import { migrated } from "./harness.ts";

test("an exported synchronous helper that reads cookies() is left for you, rather than changing its return value", async () => {
  const input = `import { cookies } from "next/headers";\nexport function theme() { return cookies().get("t")?.value ?? "light"; }\n`;
  for (const path of ["lib/theme.ts", "app/page.ts"]) {
    const result = await migrated(path, input);
    assert.ok("left" in result);
    assert.match(result.left!, /doesn't call itself/);
    assert.match(result.text!, /TODO\(next15-async-request\): Sync request helper/);
    assert.ok(result.text!.endsWith(input));
  }
});

test("a props read inside a nested callback isn't awaited in a synchronous callback", async () => {
  for (const input of [
    `export default function Page(props: { params: { id: string } }) { return <ul>{[1, 2].map((i) => <li key={i}>{props.params.id}</li>)}</ul>; }`,
    `const nextParams = {};\nexport default function Page({ params }: { params: { id: string } }) { return [1].map(() => params.id); }`,
  ]) {
    const result = await migrated("app/[id]/page.tsx", input);
    assert.ok("left" in result);
    assert.match(result.left!, /synchronous callback/);
    assert.match(result.text!, /TODO\(next15-async-request\)/);
    assert.ok(result.text!.endsWith(input));
  }
});

test("a props read can be awaited inside an already-async callback", async () => {
  const input = `export default function Page(props: { params: { id: string } }) { return [1].map(async () => props.params.id); }`;
  assert.deepEqual(await migrated("app/[id]/page.tsx", input), {
    text: input.replace("params: { id: string }", "params: Promise<{ id: string }>").replace("props.params.id", "(await props.params).id"),
  });
});

test("params handed to a child component without awaiting are left for you", async () => {
  for (const [binding, props] of [["{ params }", "params"], ["props", "props.params"]]) {
    const input = `export default function Page(${binding}: { params: { id: string } }) { return <Post params={${props}} />; }`;
    const result = await migrated("app/[id]/page.tsx", input);
    assert.ok("left" in result);
    assert.match(result.left!, /params is passed on without being awaited/);
    assert.match(result.text!, /TODO\(next15-async-request\): Review the async route props contract/);
    assert.ok(result.text!.endsWith(input));
  }
});

test("route params typed by an imported Props are left for you", async () => {
  const input = 'import type { Props } from "./types";\nexport default function Page({ params }: Props) { return params.id; }';
  const result = await migrated("app/[id]/page.tsx", input);
  assert.ok("left" in result);
  assert.match(result.left!, /cannot update the props type Props/);
  assert.ok(result.text!.endsWith(input));
});

test("awaits params in generated metadata image files", async () => {
  const input = `export default function Image({ params }: { params: { id: string } }) { return render(params.id); }`;
  for (const name of ["opengraph-image", "twitter-image", "icon", "apple-icon"]) {
    const result = await migrated(`src/app/[id]/${name}.tsx`, input);
    assert.deepEqual(result, { text: `export default async function Image({ params: nextParams }: { params: Promise<{ id: string }> }) { const params = await nextParams; return render(params.id); }` });
  }
  assert.deepEqual(await migrated("lib/icon.tsx", input), { unchanged: true });
});

test("runtime = experimental-edge becomes edge in App Router entries only", async () => {
  const input = `export const runtime = "experimental-edge";\nexport default function Page() { return null; }`;
  assert.deepEqual(await migrated("app/page.tsx", input), { text: input.replace("experimental-edge", "edge") });
  assert.deepEqual(await migrated("lib/helpers.ts", input), { unchanged: true });
});

test("destructured params can still be unwrapped outside the callback", async () => {
  const result = await migrated("app/[id]/page.tsx", `export default function Page({ params }: { params: { id: string } }) { return [1].map(() => params.id); }`);
  assert.ok("text" in result);
  assert.match(result.text!, /const params = await nextParams; return \[1\].map\(\(\) => params.id\)/);
});
