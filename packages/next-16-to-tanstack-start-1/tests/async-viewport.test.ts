import assert from "node:assert/strict";
import { test } from "node:test";
import ts from "typescript";
import { LAYOUT, PAGE, migrate } from "./harness.ts";

const asyncViewport = `export async function generateViewport() {
  return { themeColor: "#315271" };
}`;

/** Check the actual route text with tsc, without needing the app's generated route tree or dependencies. */
function invalidAwait(routes: Record<string, string>): string {
  const options = {
    jsx: ts.JsxEmit.Preserve,
    target: ts.ScriptTarget.ESNext,
    noLib: true,
    noResolve: true,
    types: [],
  };
  const program = ts.createProgram(Object.keys(routes), options, {
    ...ts.createCompilerHost(options),
    getSourceFile: (name, target) => routes[name] === undefined ? undefined : ts.createSourceFile(name, routes[name], target),
  });
  // Depending on the expression, tsc can parse invalid `await` as a call to an unbound identifier.
  return ts.getPreEmitDiagnostics(program)
    .filter(({ code }) => code === 1308 || code === 2311)
    .map(({ file, start, code, messageText }) =>
      `${file?.fileName}:${file && start !== undefined ? file.getLineAndCharacterOfPosition(start).line + 1 : "?"} TS${code}: ${ts.flattenDiagnosticMessageText(messageText, " ")}`)
    .join("\n");
}

test("viewport generators are awaited in async normal and not-found work, without changing static head", async () => {
  const out = await migrate({
    "app/layout.tsx": `${LAYOUT}\n${asyncViewport}\n`,
    "app/paint/page.tsx": `${PAGE}\n${asyncViewport}\n`,
    "app/mixed/page.tsx": `${PAGE}\n${asyncViewport}\nexport const metadata = { title: "Palette" };\n`,
    "app/stream/page.tsx": `${PAGE}\nexport { readPalette as generateViewport } from "./palette";\n`,
    "app/stream/palette.ts": `async function palette() { return { themeColor: "#395b73" }; }
export function readPalette() { return palette(); }
`,
    "app/stream/loading.tsx": `export default function Loading() { return <p>Waiting</p>; }\n`,
    "app/caught/page.tsx": `import { notFound } from "next/navigation";
export default function Page() { notFound(); }
${asyncViewport}
`,
    "app/caught/not-found.tsx": `export default async function Missing() {
  await Promise.resolve();
  return <p>Missing</p>;
}
`,
    "app/guard/layout.tsx": `import { notFound } from "next/navigation";
export default function Guard({ children }: { children: React.ReactNode }) {
  if (!children) notFound();
  return children;
}
${asyncViewport}
`,
    "app/guard/static/page.tsx": `${PAGE}\nexport const viewport = { themeColor: "#204060" };\n`,
    "app/guard/dynamic/page.tsx": `${PAGE}\n${asyncViewport}\n`,
    "app/metadata/page.tsx": `${PAGE}\nexport async function generateMetadata() { return { title: "Palette" }; }\n`,
  });
  const routes: Record<string, string> = {};
  const route = (id: string) => {
    const path = `src/routes/${id}.tsx`;
    const text = out[path];
    assert.equal(typeof text, "string", path);
    return (routes[path] = text!);
  };
  const paint = route("paint/index");
  const mixed = route("mixed/index");
  const stream = route("stream/index");
  const caught = route("caught/index");
  const guard = route("guard/route");
  const staticPage = route("guard/static/index");
  const dynamicPage = route("guard/dynamic/index");
  const metadata = route("metadata/index");
  const root = route("__root");
  const plain = route("index");
  assert.equal(invalidAwait(routes), "");

  const generate = /head: metadataToHead\([^,]+, await \(generateViewport/;
  assert.match(paint, generate);
  assert.match(paint, /}, "__root__", async \(\) => metadataToHead\(undefined, await \(generateViewport/);
  assert.match(mixed, /async \(\) => metadataToHead\(metadata, await \(generateViewport/);
  assert.match(stream, /recoverRouteWork\(async \(\) =>/);
  assert.match(stream, /async \(\) => metadataToHead\(undefined, await \(generateViewport/);
  assert.match(caught, /await headForNotFound\(async \(\) => metadataToHead\(undefined, await \(generateViewport/);
  assert.match(guard, /const value = \{ head: metadataToHead\(undefined, await \(generateViewport/);
  assert.match(guard, generate);
  assert.match(root, generate);

  assert.match(staticPage, /}, "__root__", \(\) => metadataToHead\(undefined, viewport\)/);
  assert.match(staticPage, /const loadStaticHead = createServerFn/);
  assert.doesNotMatch(dynamicPage, /loadStaticHead/);
  assert.match(metadata, /async \(\) => metadataToHead\(await \(generateMetadata/);
  assert.doesNotMatch(plain, /metadataToHead/);
});
