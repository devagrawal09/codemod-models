// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/action-refresh.mjs next|start
// Use an installed Chromium: https://playwright.dev/docs/browsers#install-browsers
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, withBuiltServer } from "./built-fixture.mjs";

const side = process.argv[2];
assert.ok(side === "next" || side === "start");
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const calls = {
  set: '(await cookies()).set("lang", "fr")',
  delete: '(await cookies()).delete("lang")',
  path: 'revalidatePath("/")',
  otherPath: 'revalidatePath("/destination")',
  // The one-argument form still works at runtime, but has a required profile in Next 16's types.
  tag: 'Reflect.apply(revalidateTag, undefined, ["test"])',
  tagMax: 'revalidateTag("test", "max")',
  tagExpire: 'revalidateTag("test", { expire: 0 })',
  update: 'updateTag("test")',
  refresh: 'refresh()',
  noop: '"use server"', // Redundant directive on an export of this "use server" module.
  redirect: 'redirect("/destination")',
};
const files = {
  "package.json": JSON.stringify({
    name: "action-refresh", private: true, type: "module",
    dependencies: { next: "16.3.8", react: "19.2.7", "react-dom": "19.2.7" },
    devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^24.0.0" },
  }),
  "app/layout.tsx": `export default function Layout({ children }: { children: React.ReactNode }) {
    return <html><body>{children}</body></html>;
  }`,
  "app/page.tsx": `import { randomUUID } from "node:crypto";
  import { cookies } from "next/headers";
  import { Controls } from "./controls";
  export default async function Page() {
    const lang = (await cookies()).get("lang")?.value === "fr" ? "fr" : "en";
    return <><p id="locale" data-render={randomUUID()}>{lang}</p><Controls /></>;
  }`,
  "app/destination/page.tsx": `export default function Destination() { return <h1>Destination</h1> }`,
  "app/actions.ts": `"use server";
  import { cookies } from "next/headers";
  import { refresh, revalidatePath, revalidateTag, updateTag } from "next/cache";
  import { redirect } from "next/navigation";
  ${Object.entries(calls).map(([name, call]) => `export async function ${name === "delete" ? "remove" : name === "redirect" ? "go" : name === "refresh" ? "doRefresh" : name}() { ${call}; }`).join("\n")}`,
  "app/controls.tsx": `"use client";
  import { useEffect, useState } from "react";
  import { set, remove, path, otherPath, tag, tagMax, tagExpire, update, doRefresh, noop, go } from "./actions";
  const actions = { set, delete: remove, path, otherPath, tag, tagMax, tagExpire, update, refresh: doRefresh, noop, redirect: go };
  export function Controls() {
    const [ready, setReady] = useState(false);
    const [done, setDone] = useState("");
    useEffect(() => setReady(true), []);
    return <>{Object.entries(actions).map(([name, action]) => <button key={name} disabled={!ready}
      onClick={async () => { await action(); setDone(name); }}>{name}</button>)}<output>{done}</output></>;
  }`,
};

const dir = mkdtempSync(join(tmpdir(), `action-refresh-${side}-`));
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
      const rows = {};
      for (const name of Object.keys(calls)) {
        const context = await browser.newContext({ serviceWorkers: "block" });
        await context.route("**/*", (route) => route.request().url().startsWith(`${origin}/`) ? route.continue() : route.abort());
        if (name === "delete") await context.addCookies([{ name: "lang", value: "fr", url: origin }]);
        const page = await context.newPage();
        await page.goto(origin);
        const locale = page.locator("#locale");
        const before = await locale.getAttribute("data-render");
        await page.getByRole("button", { name, exact: true }).click();
        if (name === "redirect") {
          await page.waitForURL(`${origin}/destination`);
          await page.getByRole("heading", { name: "Destination" }).waitFor();
          rows[name] = { destination: true };
        } else {
          await page.locator("output").getByText(name, { exact: true }).waitFor();
          const elapsed = Date.now();
          const rerendered = await page.waitForFunction((id) => document.querySelector("#locale")?.getAttribute("data-render") !== id,
            before, { timeout: 1800 }).then(() => true, (error) => {
            if (error.name !== "TimeoutError") throw error;
            return false;
          });
          rows[name] = { rerendered, locale: await locale.textContent() };
          console.log(name, rows[name], `(+${Date.now() - elapsed}ms after action returned)`);
        }
        await context.close();
      }
      console.log(JSON.stringify(rows));
      const expect = (rerendered, locale = "en") => ({ rerendered, locale });
      assert.deepEqual(rows, {
        set: expect(true, "fr"), delete: expect(true), path: expect(true), otherPath: expect(true),
        tag: expect(true), tagMax: expect(false), tagExpire: expect(true), update: expect(true),
        refresh: expect(true), noop: expect(false), redirect: { destination: true },
      });
    });
  } finally {
    await browser.close();
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
