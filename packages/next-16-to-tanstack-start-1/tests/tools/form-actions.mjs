// node tests/tools/form-actions.mjs <package dir> <next|start> <out.json>   (FORMS_TOOLS: a folder with playwright installed)
// Server actions called from forms, on a built Next.js app or the same app migrated by the package at <package dir>:
// every action records what it receives (FormData entries with Files described, other arguments with their types)
// in actions.log; Chromium drives each page with JavaScript, and the plain form pages also without it.
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const [pkgArg, framework, outArg] = process.argv.slice(2);
const pkg = resolve(pkgArg);
const { buildMigrated, buildNext, run, withBuiltServer } = await import(pathToFileURL(join(pkg, "tests/tools/built-fixture.mjs")).href);
const tools = resolve(process.env.FORMS_TOOLS ?? join(dirname(fileURLToPath(import.meta.url)), "tools"));
const { chromium } = await import(pathToFileURL(join(tools, "node_modules/playwright/index.mjs")).href);

const describe = `function describe(value) {
  if (value instanceof FormData) return { FormData: [...value.entries()].map(([key, item]) => [key, typeof item === "string" ? item : { File: item.name, size: item.size, type: item.type, isFile: item instanceof File }]) };
  if (value === undefined) return { undefined: true };
  if (value instanceof Date) return { Date: value.toISOString() };
  if (value instanceof Map) return { Map: [...value].map(([k, v]) => [describe(k), describe(v)]) };
  if (value instanceof Set) return { Set: [...value].map(describe) };
  if (typeof value === "bigint") return { BigInt: String(value) };
  if (typeof value === "number" && !Number.isFinite(value)) return { Number: String(value) };
  if (Array.isArray(value)) return value.map(describe);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, describe(v)]));
  return value;
}`;
const files = {
  "package.json": JSON.stringify({ name: "forms", private: true, type: "module", dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" }, devDependencies: { typescript: "^5.9.3", "@types/react": "^19.2.0", "@types/node": "^22.0.0" } }),
  "app/layout.tsx": `export default function RootLayout({ children }: { children: React.ReactNode }) {\n  return <html lang="en"><body>{children}</body></html>;\n}\n`,
  "app/page.tsx": `export default function Home() { return <p>home</p>; }\n`,
  "app/done/page.tsx": `export default async function Done({ searchParams }: { searchParams: Promise<Record<string, string>> }) { return <p id="done">DONE x={(await searchParams).x}</p>; }\n`,
  "app/actions.ts": `"use server";
import { appendFileSync } from "node:fs";
import { notFound, redirect } from "next/navigation";
${describe}
const log = (action: string, args: unknown[]) => appendFileSync("actions.log", JSON.stringify({ action, args: args.map(describe) }) + "\\n");
export async function record(...args: unknown[]) {
  log("record", args);
}
export async function recordValue(...args: unknown[]) {
  log("recordValue", args);
  return "returned-value";
}
export async function slow(...args: unknown[]) {
  await new Promise((resolve) => setTimeout(resolve, 800));
  log("slow", args);
}
export async function withState(previous: unknown, formData: FormData) {
  log("withState", [previous, formData]);
  const count = ((previous as { count?: number } | undefined)?.count ?? 0) + 1;
  return { count, when: new Date(0), tags: new Set(["a"]), missing: undefined, big: BigInt(10) };
}
export async function toRedirect(formData: FormData) {
  log("toRedirect", [formData]);
  redirect("/done?x=1");
}
export async function toNotFound(formData: FormData) {
  log("toNotFound", [formData]);
  notFound();
}
`,
  "app/not-found.tsx": `export default function NotFound() { return <p id="nf">ROOT-NOT-FOUND</p>; }\n`,
  // A Server Component form: two values for one name, a file, the submit button's own name and value.
  "app/sc-form/page.tsx": `import { record } from "../actions";\nexport default function Page() {\n  return <form action={record}><input name="a" defaultValue="1" /><input name="m" defaultValue="x" /><input name="m" defaultValue="y" /><input type="file" name="f" /><button id="go" name="btn" value="go">go</button></form>;\n}\n`,
  "app/cc-form/form.tsx": `"use client";\nimport { record } from "../actions";\nexport function Form() {\n  return <form action={record}><input name="a" defaultValue="1" /><input name="m" defaultValue="x" /><input name="m" defaultValue="y" /><input type="file" name="f" /><button id="go" name="btn" value="go">go</button></form>;\n}\n`,
  "app/cc-form/page.tsx": `import { Form } from "./form";\nexport default function Page() { return <Form />; }\n`,
  "app/bound/page.tsx": `import { record } from "../actions";\nexport default function Page() {\n  return <form action={record.bind(null, "bound-arg", 7)}><input name="a" defaultValue="1" /><button id="go">go</button></form>;\n}\n`,
  "app/formaction/page.tsx": `import { record } from "../actions";\nexport default function Page() {\n  return <form><input name="a" defaultValue="1" /><button id="go" formAction={record} name="b2" value="v2">go</button></form>;\n}\n`,
  "app/state/form.tsx": `"use client";\nimport { useActionState } from "react";\nimport { withState } from "../actions";\nexport function Form() {\n  const [state, action] = useActionState(withState as (state: any, formData: FormData) => Promise<any>, { count: 0 });\n  return <form action={action}><input name="a" defaultValue="1" /><button id="go">go</button><output id="state">{JSON.stringify({ count: state.count, when: state.when instanceof Date ? state.when.toISOString() : null, tags: state.tags instanceof Set ? [...state.tags] : null, missing: "missing" in state ? String(state.missing) : "absent", big: typeof state.big })}</output></form>;\n}\n`,
  "app/state/page.tsx": `import { Form } from "./form";\nexport default function Page() { return <Form />; }\n`,
  "app/status/form.tsx": `"use client";\nimport { useFormStatus } from "react-dom";\nimport { slow } from "../actions";\nfunction Status() {\n  const { pending, data } = useFormStatus();\n  return <span id="status" data-seen={pending ? "pending:" + (data?.get("a") ?? "") : ""}>{pending ? "PENDING" : "IDLE"}</span>;\n}\nexport function Form() {\n  return <form action={slow}><input name="a" defaultValue="1" /><Status /><button id="go">go</button></form>;\n}\n`,
  "app/status/page.tsx": `import { Form } from "./form";\nexport default function Page() { return <Form />; }\n`,
  "app/redirect/page.tsx": `import { toRedirect } from "../actions";\nexport default function Page() {\n  return <form action={toRedirect}><input name="a" defaultValue="1" /><button id="go">go</button></form>;\n}\n`,
  "app/notfound/page.tsx": `import { toNotFound } from "../actions";\nexport default function Page() {\n  return <form action={toNotFound}><input name="a" defaultValue="1" /><button id="go">go</button></form>;\n}\n`,
  "app/returned/button.tsx": `"use client";\nimport { useState } from "react";\nimport { recordValue } from "../actions";\nexport function Button() {\n  const [value, setValue] = useState("none");\n  return <><button id="go" onClick={async () => { const form = new FormData(); form.set("k", "v"); setValue(String(await recordValue(form, "extra"))); }}>go</button><output id="returned">{value}</output></>;\n}\n`,
  "app/returned/page.tsx": `import { Button } from "./button";\nexport default function Page() { return <Button />; }\n`,
};
// [page, with JavaScript, without JavaScript, file to attach]
const cases = [
  ["/sc-form", true, true, true],
  ["/cc-form", true, true, true],
  ["/bound", true, true, false],
  ["/formaction", true, true, false],
  ["/state", true, false, false],
  ["/status", true, false, false],
  ["/redirect", true, true, false],
  ["/notfound", true, true, false],
  ["/returned", true, false, false],
];

const dir = mkdtempSync(join(process.env.TMPDIR ?? "_tmp", `forms-${framework}-`));
const results = [];
try {
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  writeFileSync(join(dir, "note.txt"), "hello file\n");
  run(dir, "npm", ["install", "--no-audit", "--no-fund"]);
  (framework === "next" ? buildNext : buildMigrated)(dir);
  const logFile = join(dir, "actions.log");
  const entries = () => (existsSync(logFile) ? readFileSync(logFile, "utf8").split("\n").filter(Boolean).map((line) => JSON.parse(line)) : []);
  const browser = await chromium.launch();
  try {
    await withBuiltServer(dir, { framework }, async (origin) => {
      for (const [path, js, noJs, file] of cases)
        for (const javaScriptEnabled of [true, false]) {
          if ((javaScriptEnabled && !js) || (!javaScriptEnabled && !noJs)) continue;
          const context = await browser.newContext({ javaScriptEnabled });
          await context.route(/^(?!http:\/\/127\.0\.0\.1:)/, (route) => route.abort());
          const page = await context.newPage();
          const errors = [];
          page.on("pageerror", (error) => errors.push(String(error).slice(0, 200)));
          const before = entries().length;
          const row = { path, js: javaScriptEnabled };
          try {
            await page.goto(origin + path);
            if (javaScriptEnabled) await page.waitForTimeout(1200);
            if (file) await page.setInputFiles('input[type="file"]', join(dir, "note.txt"));
            const clicks = path === "/state" ? 2 : 1;
            let seen = "";
            for (let i = 0; i < clicks; i++) {
              await page.click("#go");
              if (path === "/status") {
                for (let t = 0; t < 20 && !seen; t++) {
                  seen = (await page.getAttribute("#status", "data-seen").catch(() => "")) ?? "";
                  if (!seen) await page.waitForTimeout(50);
                }
              }
              await page.waitForTimeout(1500);
            }
            row.url = page.url().replace(origin, "");
            row.text = (await page.locator("body").innerText()).replace(/\s+/g, " ").slice(0, 300);
            if (path === "/status") row.pendingSeen = seen;
          } catch (error) {
            row.error = String(error).slice(0, 300);
          }
          row.received = entries().slice(before);
          row.pageErrors = errors;
          results.push(row);
          await context.close();
        }
    });
  } finally {
    await browser.close();
  }
} finally {
  writeFileSync(resolve(outArg), JSON.stringify(results, null, 1));
  rmSync(dir, { recursive: true, force: true });
}
console.log("done", results.length);