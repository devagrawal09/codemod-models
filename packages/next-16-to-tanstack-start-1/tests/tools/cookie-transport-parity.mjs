// node --test tests/tools/cookie-transport-parity.mjs
// COOKIE_ISOLATION_ONLY=1 skips the browser and runs just the HTTP overlap test.
// Builds stock Next 16.2 and CLI-migrated Start; uses only synthetic theme cookies.
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { request } from "node:http";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { run, withBuiltServer } from "./built-fixture.mjs";

const workspace = fileURLToPath(new URL("../../../../", import.meta.url));
const workflow = fileURLToPath(new URL("../../", import.meta.url));
const modules = join(workspace, "node_modules");
const cli = process.env.CODEMOD_CLI ?? join(modules, ".bin/codemod");
const scarf = "violet".repeat(490) + "+/=%";
const swatch = "sky+/=%2F%";
const replacement = "cloud+/=%25";
const headerProbe = "check+/=%25";
const cases = {
  absent: undefined,
  "similar names only": "swatch-old=sand; scarf-old=linen",
  empty: "swatch=; scarf=linen",
  plain: "swatch=sand; scarf=linen",
  raw: "swatch=sky+/==; scarf=linen",
  "encoded plus": "swatch=sky%2B; scarf=linen",
  "encoded slash": "swatch=sky%2F; scarf=linen",
  "encoded equals": "swatch=sky%3D; scarf=linen",
  "encoded percent": "swatch=sky%25; scarf=linen",
  encoded: "swatch=sky%2B%2F%3D%25; scarf=linen",
  "encoded twice": "swatch=sky%252B%252F%253D%2525; scarf=linen",
  "long encoded": "swatch=sand; scarf=" + encodeURIComponent(scarf),
  "bare near miss": "swatch; scarf=linen",
  "bad percent escape": "swatch=sky%XZ; scarf=linen",
};
const values = {
  absent: [null, null],
  "similar names only": [null, null],
  empty: ["", "linen"],
  plain: ["sand", "linen"],
  raw: ["sky+/==", "linen"],
  "encoded plus": ["sky+", "linen"],
  "encoded slash": ["sky/", "linen"],
  "encoded equals": ["sky=", "linen"],
  "encoded percent": ["sky%", "linen"],
  encoded: ["sky+/=%", "linen"],
  "encoded twice": ["sky%2B%2F%3D%25", "linen"],
  "long encoded": ["sand", scarf],
  "bare near miss": ["true", "linen"],
  "bad percent escape": [null, "linen"],
};
const files = {
  "package.json": JSON.stringify({
    name: "cookie-transport-fixture", type: "module", private: true,
    scripts: { build: "next build", start: "next start" },
    dependencies: { next: "16.2.0", react: "19.2.7", "react-dom": "19.2.7" },
  }),
  ".gitignore": "node_modules/\n.next/\n.output/\n",
  "app/layout.jsx": `export default function Layout({ children }) {
    return <html lang="en"><body>{children}</body></html>;
  }`,
  "app/page.jsx": `export default function Page() { return <p>home</p>; }`,
  "app/cookie-action/theme.ts": `
import { cookies } from "next/headers";
export async function mutateTheme() {
  const jar = await cookies();
  const options = { path: "/", sameSite: "lax" } as const;
  const snapshot = (store = jar) => Object.fromEntries(["swatch", "scarf", "trim", "accent"].map(name => [name, {
    get: store.get(name)?.value ?? null,
    has: store.has(name),
    all: store.getAll(name).map(cookie => cookie.value),
  }]));
  const before = snapshot();
  jar.set("swatch", ${JSON.stringify(swatch)}, options);
  jar.set("scarf", ${JSON.stringify(scarf)}, options);
  jar.set("trim", "rose+", options);
  const set = snapshot();
  jar.set("swatch", ${JSON.stringify(replacement)}, options);
  const overwrite = snapshot();
  jar.delete("trim");
  return { before, set, overwrite, delete: snapshot(), fresh: snapshot(await cookies()) };
}
`,
  "app/cookie-action/actions.ts": `"use server";
import { mutateTheme } from "./theme";
export async function changeTheme() { return mutateTheme(); }
`,
  "app/cookie-action/button.tsx": `"use client";
import { useEffect, useState } from "react";
import { changeTheme } from "./actions";
export default function Button() {
  const [ready, setReady] = useState(false);
  const [result, setResult] = useState<Awaited<ReturnType<typeof changeTheme>>>();
  useEffect(() => setReady(true), []);
  return <>
    <button disabled={!ready} onClick={async () => setResult(await changeTheme())}>Change theme</button>
    <pre id="action-theme">{result ? JSON.stringify(result) : ""}</pre>
  </>;
}
`,
  "app/cookie-action/page.tsx": `
import { cookies } from "next/headers";
import Button from "./button";
export default async function Page() {
  const jar = await cookies();
  const theme = ["swatch", "scarf", "trim", "accent"].map(name => jar.get(name)?.value ?? null);
  return <main><pre id="server-theme">{JSON.stringify(theme)}</pre><Button /></main>;
}
`,
  "app/cookie-read/route.ts": `
import { cookies, headers } from "next/headers";
import { type NextRequest } from "next/server";
export async function GET(request: NextRequest) {
  const h = await headers();
  const c = await cookies();
  return Response.json({
    requestHeaders: [request.headers.get("cookie"), request.headers.get("x-swatch")],
    ambientHeaders: [h.get("cookie"), h.get("x-swatch")],
    requestCookies: ["swatch", "scarf"].map(name => request.cookies.get(name)?.value ?? null),
    ambientCookies: ["swatch", "scarf"].map(name => c.get(name)?.value ?? null),
  });
}
`,
  "app/theme-overlap/route.ts": `
import { cookies } from "next/headers";
import type { NextRequest } from "next/server";

// Only barrier state is shared between handlers, never a cookie or its value.
const gates = new Map<string, {
  reached: ReturnType<typeof Promise.withResolvers<void>>,
  release: ReturnType<typeof Promise.withResolvers<void>>,
}>();
function gate(name: string) {
  let current = gates.get(name);
  if (!current) {
    current = { reached: Promise.withResolvers<void>(), release: Promise.withResolvers<void>() };
    gates.set(name, current);
  }
  return current;
}
async function park(name: string) {
  const current = gate(name);
  current.reached.resolve();
  await current.release.promise;
  gates.delete(name);
}
export async function PATCH(request: NextRequest) {
  const q = request.nextUrl.searchParams;
  const current = gate(q.get("stage")!);
  await current.reached.promise;
  if (q.has("release")) current.release.resolve();
  return Response.json({ reached: true });
}
function snapshot(jar: Awaited<ReturnType<typeof cookies>>) {
  return ["theme-color", "theme-trim"].map(name => [
    jar.get(name)?.value ?? null, jar.has(name), jar.getAll(name).map(cookie => cookie.value),
  ]);
}
export async function GET(request: NextRequest) {
  const held = await cookies();
  const before = snapshot(held);
  if (request.nextUrl.searchParams.has("hold")) await park("reader");
  return Response.json({ before, held: snapshot(held), fresh: snapshot(await cookies()) });
}
export async function POST(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("writer");
  const held = await cookies();
  const options = { path: "/", sameSite: "lax" } as const;
  const sample = async () => ({ held: snapshot(held), fresh: snapshot(await cookies()) });
  const before = await sample();
  held.set("theme-color", id + "-pastel", options);
  await park(id + "-set");
  const set = await sample();
  (await cookies()).set({ name: "theme-color", value: id + "-bright", ...options });
  await park(id + "-overwrite");
  const overwrite = await sample();
  (await cookies()).delete("theme-trim");
  await park(id + "-delete");
  return Response.json({ before, set, overwrite, delete: await sample() });
}
`,
  "app/cookie-write/route.ts": `
import { cookies } from "next/headers";
import { NextRequest, NextResponse } from "next/server";
import { mutateTheme } from "../cookie-action/theme";
const swatch = ${JSON.stringify(swatch)};
const scarf = ${JSON.stringify(scarf)};
const options = { path: "/", sameSite: "lax" } as const;
export async function POST(request: NextRequest) {
  const mode = request.nextUrl.searchParams.get("mode");
  if (mode === "store") {
    return Response.json({ steps: await mutateTheme() });
  }
  if (mode === "store-two") {
    const jar = await cookies();
    jar.set("swatch", swatch, options);
    jar.set("scarf", scarf, options);
    return Response.json({ values: ["swatch", "scarf"].map(name => jar.get(name)?.value ?? null) });
  }
  if (mode === "headers") {
    const h = new Headers();
    for (const [name, value] of [["swatch", swatch], ["scarf", scarf]])
      h.append("Set-Cookie", name + "=" + encodeURIComponent(value) + "; Path=/; SameSite=lax");
    return Response.json({ local: h.getSetCookie() }, { headers: h });
  }
  if (mode === "seed" || mode === "seed-update" || mode === "seed-percent") {
    const h = new Headers();
    h.append("Set-Cookie", mode === "seed-percent" ? "swatch=sky%25; Path=/; SameSite=lax" : "swatch=sky%2B%2F%3D; Path=/; SameSite=lax");
    h.append("Set-Cookie", "scarf=linen; Path=/; SameSite=lax");
    try {
      const result = new NextResponse(null, { headers: h });
      if (mode === "seed-update") {
        result.cookies.set("swatch", ${JSON.stringify(replacement)}, options);
        result.cookies.set("trim", "rose+", options);
      }
      return Response.json({
        values: ["swatch", "scarf", "trim"].map(name => result.cookies.get(name)?.value ?? null),
        local: result.headers.getSetCookie(),
      }, { headers: result.headers });
    } catch (error) {
      return Response.json({ error: error instanceof Error ? error.name : String(error) });
    }
  }
  const result = NextResponse.json({ written: true });
  result.cookies.set("swatch", swatch, options);
  result.cookies.set({ name: "scarf", value: scarf, ...options });
  if (mode === "response-direct") return result;
  return Response.json({
    values: ["swatch", "scarf"].map(name => result.cookies.get(name)?.value ?? null),
    local: result.headers.getSetCookie(),
  }, { headers: result.headers });
}
`,
};

function hit(origin, path, { method = "GET", cookie } = {}) {
  const headers = { "X-Swatch": headerProbe };
  if (cookie !== undefined) headers.Cookie = cookie;
  return new Promise((resolve, reject) => {
    const req = request(new URL(path, origin), { method, headers }, res => {
      const lines = [];
      for (let i = 0; i < res.rawHeaders.length; i += 2)
        if (res.rawHeaders[i].toLowerCase() === "set-cookie") lines.push(res.rawHeaders[i + 1]);
      let body = "";
      res.setEncoding("utf8").on("data", part => { body += part; });
      res.on("error", reject);
      res.on("end", () => {
        try {
          assert.equal(res.statusCode, 200, `${method} ${path}: ${body.slice(0, 300)}`);
          resolve({ body: JSON.parse(body), lines });
        } catch (error) { reject(error); }
      });
    });
    req.on("error", reject);
    req.setTimeout(10_000, () => req.destroy(new Error(`timeout: ${method} ${path}`)));
    req.end();
  });
}

const initialCookies = "trim=mist; accent=amber";
async function checkOverlap(origin) {
  const path = "/theme-overlap";
  const control = async (stage, release = false) => {
    const { body, lines } = await hit(origin, `${path}?stage=${stage}${release ? "&release" : ""}`, { method: "PATCH" });
    assert.deepEqual(body, { reached: true }, stage);
    assert.deepEqual(lines, [], `${stage}: control response must not emit cookies`);
  };
  const start = (suffix, init) => {
    const pending = hit(origin, path + suffix, init);
    // A failing assertion can end the test before these parked requests resume.
    pending.catch(() => {});
    return pending;
  };
  const state = (...values) => values.map(value => [value, value !== null, value === null ? [] : [value]]);
  const readerState = (...values) => {
    const result = state(...values);
    return { before: result, held: result, fresh: result };
  };
  const input = color => `theme-color=${color}; theme-trim=linen`;
  const read = async (color, stage) => {
    const result = await hit(origin, path, { cookie: color === null ? undefined : input(color) });
    assert.deepEqual(result.body, readerState(color, color === null ? null : "linen"), stage);
    assert.deepEqual(result.lines, [], `${stage}: read response must not emit cookies`);
  };

  const stale = start("?hold", { cookie: input("reader-original") });
  await control("reader");
  const a = start("?writer=rose", { method: "POST", cookie: input("rose-original") });
  await control("rose-set");
  await read("rose-original", "new request with identical input while rose is parked after set");
  const b = start("?writer=sky", { method: "POST", cookie: input("sky-original") });
  await control("sky-set");
  await read(null, "empty request while both writers are parked after set");

  await control("rose-set", true);
  await control("rose-overwrite");
  await read("observer-original", "independent read after rose overwrite");
  await control("sky-set", true);
  await control("sky-overwrite");
  await read("sky-original", "new request after sky overwrite");

  await control("sky-overwrite", true);
  await control("sky-delete");
  await read("sky-original", "new request retains trim after sky deletes it");
  await control("rose-overwrite", true);
  await control("rose-delete");
  await read(null, "empty request after both delete");

  await control("reader", true);
  assert.deepEqual(await stale, { body: readerState("reader-original", "linen"), lines: [] },
    "reader acquired before either writer, resumed after both delete");
  await control("sky-delete", true);
  const sky = await b;
  await read("sky-original", "fresh request after sky returns, with rose still parked");
  await control("rose-delete", true);
  const rose = await a;
  for (const [id, { body, lines }] of [["rose", rose], ["sky", sky]]) {
    const both = (...values) => ({ held: state(...values), fresh: state(...values) });
    assert.deepEqual(body, {
      before: both(`${id}-original`, "linen"),
      set: both(`${id}-pastel`, "linen"),
      overwrite: both(`${id}-bright`, "linen"),
      delete: both(`${id}-bright`, ""),
    }, `${id}: held and fresh stores agree across interleaved set, overwrite and delete`);
    assert.equal(lines.length, 2, `${id}: only own final overwrite and deletion emitted`);
    assert.ok(lines.map(normalizeSameSite).includes(cookieLine("theme-color", `${id}-bright`)), `${id}: own final color`);
    const deletion = lines.find(line => line.startsWith("theme-trim=;"));
    assert.match(deletion ?? "", /(?:Max-Age=0|Expires=Thu, 01 Jan 1970)/i, `${id}: trim deletion`);
  }
  await read(null, "fresh cookieless request after both writers complete");
  await read("rose-original", "fresh request with original cookies after both writers complete");
}

async function observe(origin, framework) {
  const reads = {};
  for (const [name, cookie] of Object.entries(cases))
    reads[name] = (await hit(origin, "/cookie-read", { cookie })).body;
  const writes = {};
  const modes = ["response", "response-direct", "headers", "store-two", "store", "seed", "seed-update"];
  if (framework === "next") modes.push("seed-percent");
  for (const mode of modes) {
    const result = await hit(origin, `/cookie-write?mode=${mode}`, { method: "POST", cookie: mode === "store" ? initialCookies : undefined });
    const cookie = result.lines.map(line => line.split(";", 1)[0]).join("; ");
    writes[mode] = { ...result, replay: (await hit(origin, "/cookie-read", { cookie: cookie || undefined })).body };
  }
  reads["new request without cookies"] = (await hit(origin, "/cookie-read")).body;
  return { reads, writes };
}

async function observeAction(origin, chromium) {
  const browser = await chromium.launch();
  try {
    const context = await browser.newContext({ serviceWorkers: "block" });
    await context.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await context.addCookies([
      { name: "trim", value: "mist", url: origin },
      { name: "accent", value: "amber", url: origin },
    ]);
    const page = await context.newPage();
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    const path = `${origin}/cookie-action`;
    assert.equal((await page.goto(path)).status(), 200);
    const readServer = async () => JSON.parse(await page.locator("#server-theme").innerText());
    const before = await readServer();
    const pending = page.waitForResponse(res => new URL(res.url()).origin === origin && res.request().method() === "POST", { timeout: 10_000 });
    await page.getByRole("button", { name: "Change theme" }).click({ timeout: 10_000 });
    const response = await pending;
    assert.equal(response.status(), 200, "theme action reached the server");
    const lines = (await response.headersArray()).filter(h => h.name.toLowerCase() === "set-cookie").map(h => h.value);
    await page.waitForFunction(() => document.querySelector("#action-theme")?.textContent, undefined, { timeout: 10_000 });
    const action = JSON.parse(await page.locator("#action-theme").innerText());
    const after = await readServer();
    assert.deepEqual(errors, []);
    assert.equal((await page.reload()).status(), 200);
    return { before, after, reloaded: await readServer(), action, lines };
  } finally {
    await browser.close();
  }
}

function makeFixture(stock, target) {
  for (const [path, contents] of Object.entries(files)) {
    const target = join(stock, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, contents);
  }
  cpSync(stock, target, { recursive: true });
  for (const dir of [stock, target]) symlinkSync(modules, join(dir, "node_modules"), "dir");
}

const describe = value => value === null || value === undefined || value.length <= 64 ? JSON.stringify(value)
  : `${value.length} bytes (${value.slice(0, 16)}…${value.slice(-16)})`;
function pair(actual, expected, label) {
  assert.equal(actual.length, expected.length, `${label}: number of entries`);
  for (const [i, want] of expected.entries())
    assert.ok(actual[i] === want, `${label}[${i}]: expected ${describe(want)}, got ${describe(actual[i])}`);
}
function read(result, cookie, expected, label) {
  for (const owner of ["request", "ambient"]) {
    pair(result[`${owner}Headers`], [cookie ?? null, headerProbe], `${label} ${owner} headers`);
    pair(result[`${owner}Cookies`], expected, `${label} ${owner} cookies`);
  }
}
const cookieLine = (name, value) => `${name}=${encodeURIComponent(value)}; Path=/; SameSite=lax`;
const setValues = [swatch, scarf];
const setLines = [cookieLine("swatch", swatch), cookieLine("scarf", scarf)];
const seedValues = ["sky+/=", "linen"];
const seedLines = [cookieLine("swatch", seedValues[0]), cookieLine("scarf", seedValues[1])];
const replayHeader = lines => lines.map(line => line.split(";", 1)[0]).join("; ");
// SameSite values are case insensitive; do not mistake a casing difference for a transport regression.
const normalizeSameSite = line => line.replace(/; SameSite=Lax$/, "; SameSite=lax");
const initial = [null, null, "mist", "amber"];
const mutated = [replacement, scarf, "", "amber"];
const stages = {
  before: initial,
  set: [swatch, scarf, "rose+", "amber"],
  overwrite: [replacement, scarf, "rose+", "amber"],
  delete: mutated,
  fresh: mutated,
};

function themeStage(observed, expected, stage) {
  for (const [i, name] of ["swatch", "scarf", "trim", "accent"].entries()) {
    const want = expected[i];
    const { get, has, all } = observed[name];
    pair([get], [want], `${stage} get(${name})`);
    assert.equal(has, want !== null, `${stage} has(${name})`);
    pair(all, want === null ? [] : [want], `${stage} getAll(${name})`);
  }
}

function mutationWire(lines) {
  assert.equal(lines.length, 3, "one independent line each for the final swatch, scarf and deleted trim");
  const trim = lines.find(line => line.startsWith("trim=;"));
  assert.ok(trim?.includes("Path=/") && /; (?:Max-Age=0(?:;|$)|Expires=Thu, 01 Jan 1970 00:00:00 GMT(?:;|$))/.test(trim),
    `trim has a deletion directive: ${trim}`);
  pair(lines.filter(line => line !== trim).map(normalizeSameSite).sort(),
    [cookieLine("swatch", replacement), cookieLine("scarf", scarf)].sort(), "final values, no duplicates");
}

async function checks(t, framework, observed) {
  const { reads, writes, action } = observed;
  await t.test("valid values, distinct near names, and both raw headers APIs", () => {
    for (const [name, cookie] of Object.entries(cases))
      if (name !== "bare near miss" && name !== "bad percent escape") read(reads[name], cookie, values[name], name);
    read(reads["new request without cookies"], undefined, [null, null], "writes do not spill into a new request");
  });
  for (const name of ["bare near miss", "bad percent escape"]) {
    for (const owner of ["request", "ambient"])
      await t.test(`${name}: ${owner} headers stay raw and the neighboring cookie is intact`, () => {
        pair(reads[name][`${owner}Headers`], [cases[name], headerProbe], `${owner} headers`);
        const found = reads[name][`${owner}Cookies`];
        assert.equal(found[1], "linen", `${owner} neighboring cookie`);
        // Observe the source behavior separately from the documented parser gap.
        if (framework === "next") pair(found, values[name], `${owner} stock cookies`);
      });
  }
  await t.test("ResponseCookies read back both freshly set values", () => {
    pair(writes.response.body.values, setValues, "ResponseCookies values before sending");
    pair(writes.response.body.local.map(normalizeSameSite), setLines, "local Set-Cookie headers");
  });
  await t.test("cookies() can read both values immediately after setting them", () => {
    pair(writes["store-two"].body.values, setValues, "same-handler cookies() get after set");
  });
  for (const mode of ["response-direct", "headers", "store-two"]) {
    await t.test(`${mode}: sends two independent Set-Cookie lines and both values replay`, () => {
      pair(writes[mode].lines.map(normalizeSameSite), setLines, "wire Set-Cookie");
      read(writes[mode].replay, replayHeader(setLines), setValues, "replay through both request APIs");
      if (mode === "headers") pair(writes[mode].lines, setLines, "explicit wire spelling untouched");
    });
  }
  for (const [stage, expected] of Object.entries(stages)) {
    await t.test(`handler cookies() mutation: ${stage}`, () => themeStage(writes.store.body.steps[stage], expected, stage));
    await t.test(`server action cookies() mutation: ${stage}`, () => themeStage(action.action[stage], expected, stage));
  }
  await t.test("handler and action send only the final cookie writes and a deletion", () => {
    mutationWire(writes.store.lines);
    mutationWire(action.lines);
  });
  await t.test("the Server Component sees the written themes after the action and browser reload clears trim", () => {
    pair(action.before, initial, "before action");
    pair([action.after[0], action.after[1], action.after[3]], [replacement, scarf, "amber"], "post-action render");
    // Next renders with the staged empty trim before the browser applies its deletion;
    // Start can render from the refreshed request, where the trim has already gone.
    if (framework === "next") assert.equal(action.after[2], "", "stock post-action deletion tombstone");
    else assert.ok(action.after[2] === "" || action.after[2] === null, "post-action render no longer sees the old trim");
    pair(action.reloaded, [replacement, scarf, null, "amber"], "a new browser request");
  });
  await t.test("ResponseCookies reads both values from existing Set-Cookie", () => {
    pair(writes.seed.body.values, [...seedValues, null], "preseeded ResponseCookies");
  });
  await t.test("existing Set-Cookie lines survive and replay independently of ResponseCookies getters", () => {
    pair(writes.seed.body.local, seedLines, "local Set-Cookie for preseeded response");
    pair(writes.seed.lines, seedLines, "wire Set-Cookie for preseeded response");
    read(writes.seed.replay, replayHeader(seedLines), seedValues, "preseeded replay");
  });
  await t.test("ResponseCookies keeps the untouched seed visible after overwriting and adding values", () => {
    pair(writes["seed-update"].body.values, [replacement, seedValues[1], "rose+"], "updated ResponseCookies");
  });
  await t.test("setting cookies on a seeded response sends the untouched, replaced and new lines once each", () => {
    const [swatchLine, scarfLine, trimLine] = [
      cookieLine("swatch", replacement), seedLines[1], cookieLine("trim", "rose+"),
    ];
    const update = writes["seed-update"];
    pair(update.lines.map(normalizeSameSite).sort(), [swatchLine, scarfLine, trimLine].sort(), "wire Set-Cookie after .set");
    // Ordering can differ, but a replay must preserve the exact header this server sent.
    read(update.replay, replayHeader(update.lines), [replacement, seedValues[1]], "updated replay");
  });
  if (framework === "next") {
    await t.test("stock-only limitation: constructing with a preseeded literal percent throws URIError", () => {
      assert.deepEqual(writes["seed-percent"].body, { error: "URIError" });
      assert.deepEqual(writes["seed-percent"].lines, []);
    });
  }
}

test("cookie transport in production", { timeout: 300_000 }, async t => {
  assert.equal(JSON.parse(readFileSync(join(modules, "next/package.json"))).version, "16.2.0");
  const fixture = mkdtempSync(join(tmpdir(), "next-start-cookie-transport-"));
  const browserPath = process.env.PLAYWRIGHT_BROWSERS_PATH;
  try {
    // Run the independent HTTP barrier probes without installing a browser.
    const chromium = process.env.COOKIE_ISOLATION_ONLY === "1" ? undefined : await fixtureBrowser(fixture);
    const stock = join(fixture, "stock");
    const target = join(fixture, "target");
    makeFixture(stock, target);
    for (const [label, framework, dir, build] of [
      ["stock Next 16.2.0", "next", stock, () => run(stock, process.execPath, ["node_modules/next/dist/bin/next", "build", "--webpack"])],
      ["CLI-migrated Start", "start", target, () => buildTarget(target)],
    ]) {
      await t.test(label, async sub => {
        build();
        const observed = await withBuiltServer(dir, { framework }, async origin => {
          await sub.test("overlapping cookie writes remain request-local", () => checkOverlap(origin));
          if (!chromium) return;
          const result = await observe(origin, framework);
          return { ...result, action: await observeAction(origin, chromium) };
        });
        if (!observed) return;
        if (process.env.COOKIE_EVIDENCE) writeFileSync(
          join(process.env.COOKIE_EVIDENCE, `${framework}.json`), JSON.stringify(observed, null, 2));
        await checks(sub, framework, observed);
      });
    }
  } finally {
    if (browserPath === undefined) delete process.env.PLAYWRIGHT_BROWSERS_PATH;
    rmSync(fixture, { recursive: true, force: true });
  }
});

async function fixtureBrowser(fixture) {
  if (process.env.COOKIE_PLAYWRIGHT)
    return (await import(pathToFileURL(process.env.COOKIE_PLAYWRIGHT).href)).chromium;
  const browser = join(fixture, "browser");
  mkdirSync(browser);
  writeFileSync(join(browser, "package.json"), JSON.stringify({ private: true, dependencies: { playwright: "1.65.1" } }));
  run(browser, "npm", ["install", "--no-audit", "--no-fund"]);
  process.env.PLAYWRIGHT_BROWSERS_PATH ??= join(browser, "browsers");
  run(browser, process.execPath, ["node_modules/playwright/cli.js", "install", "chromium", "--only-shell"]);
  return (await import(pathToFileURL(join(browser, "node_modules/playwright/index.mjs")).href)).chromium;
}

function buildTarget(target) {
  // The CLI must not write to the shared workspace install used for source resolution.
  run(target, cli, ["workflow", "run", "-w", workflow, "-t", target,
    "--param", "install=false", "--param", "finalize=false",
    "--allow-dirty", "--no-interactive", "--disable-analytics"]);
  unlinkSync(join(target, "node_modules"));
  run(target, "npm", ["install", "--no-audit", "--no-fund"]);
  run(target, process.execPath, ["node_modules/vite/bin/vite.js", "build"]);
}
