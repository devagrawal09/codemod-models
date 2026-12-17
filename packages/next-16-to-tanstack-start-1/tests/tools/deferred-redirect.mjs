// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/deferred-redirect.mjs next|start
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildNext, buildMigrated, withBuiltServer } from "./built-fixture.mjs";

const side = process.argv[2];
assert.ok(side === "next" || side === "start");
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const files = {
  "package.json": JSON.stringify({
    name: "deferred-redirect", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0" },
  }),
  "app/layout.tsx": `export default function Layout({ children }: { children: React.ReactNode }) {
    return <html><body>{children}</body></html>;
  }`,
  "app/page.tsx": `"use client";
  import { useEffect, useState } from "react";
  import { useRouter } from "next/navigation";
  export default function Page() {
    const router = useRouter();
    const [ready, setReady] = useState(false);
    useEffect(() => setReady(true), []);
    return <button disabled={!ready} onClick={() => router.push("/go")}>Go</button>;
  }`,
  "app/go/layout.tsx": `import { Suspense } from "react";
  export default function Pending({ children }: { children: React.ReactNode }) {
    return <Suspense fallback={<p>Pending</p>}>{children}</Suspense>;
  }`,
  "app/go/page.tsx": `import { redirect } from "next/navigation";
  export default async function Go() {
    await new Promise<void>(done => setTimeout(done, 250));
    redirect("/target?q=1#here");
  }`,
  "app/target/page.tsx": `export default function Target() { return <h1 id="here">Target</h1> }`,
};
const dir = mkdtempSync(join(tmpdir(), `deferred-redirect-${side}-`));
try {
  for (const [path, text] of Object.entries(files)) {
    const file = join(dir, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  }
  (side === "next" ? buildNext : buildMigrated)(dir);
  const browser = await chromium.launch();
  try {
    await withBuiltServer(dir, { framework: side }, async (origin) => {
      const context = await browser.newContext({ serviceWorkers: "block" });
      await context.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      const page = await context.newPage();
      const documents = [];
      page.on("request", req => { if (req.resourceType() === "document") documents.push(new URL(req.url()).pathname); });
      await page.goto(origin);
      const startingLength = await page.evaluate(() => history.length);
      await page.getByRole("button", { name: "Go" }).click();
      const destination = `${origin}/target?q=1#here`;
      await page.waitForURL(destination);
      await page.getByRole("heading", { name: "Target" }).waitFor();
      const addedEntries = (await page.evaluate(() => history.length)) - startingLength;
      await page.evaluate(() => history.back());
      await page.waitForURL(`${origin}/`);
      await page.getByRole("button", { name: "Go" }).waitFor();
      await page.evaluate(() => history.forward());
      await page.waitForURL(destination);
      await page.getByRole("heading", { name: "Target" }).waitFor();
      console.log({ addedEntries, documents });
      assert.deepEqual({ addedEntries, documents }, { addedEntries: 1, documents: ["/"] });
      await context.close();

      const noJs = await browser.newContext({ javaScriptEnabled: false, serviceWorkers: "block" });
      await noJs.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
      const direct = await noJs.newPage();
      await direct.goto(`${origin}/go`);
      await direct.waitForURL(destination);
      await direct.getByRole("heading", { name: "Target" }).waitFor();
      await noJs.close();
    });
  } finally {
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
