// Exercise each caller on a production Next 16.2 and migrated Start request.
// CHROME=/path/to/chromium node tests/tools/connection-parity.mjs
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { pathToFileURL } from "node:url";
import { buildMigrated, buildNext, withBuiltServer } from "./built-fixture.mjs";

const dir = mkdtempSync(join(tmpdir(), "request-phases-"));
function put(path, text) {
  const file = join(dir, path);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
put("package.json", JSON.stringify({ name: "request-phases", private: true,
  scripts: { build: "next build", start: "next start" },
  dependencies: { next: "16.2.0", react: "19.2.4", "react-dom": "19.2.4" },
  devDependencies: { "playwright-core": "1.65.1", typescript: "5.9.3", "@types/react": "19.2.7", "@types/react-dom": "19.2.3", "@types/node": "24.10.1" } }));
put(".gitignore", "node_modules/\n.next/\n.output/\n");
put("app/layout.tsx", `export default function Layout({children}: {children: React.ReactNode}) {return <html><body>{children}</body></html>}`);
put("app/page.tsx", `import Link from 'next/link';export default function Home(){return <Link href="/status" prefetch={false}>status</Link>}`);
put("app/api/pulse/route.ts", `import {connection, after} from 'next/server';
import {headers} from 'next/headers';
const check = async () => { try { await connection(); return 'ok' } catch { return 'rejected' } };
const events: Record<string,string> = {};
const gates: Record<string,()=>void> = {};
export async function GET(request: Request) {
  const key = new URL(request.url).searchParams.get('key')!;
  if (key === 'read') {
    if (events['one:after'] && events['two:after']) for (const release of Object.values(gates)) release();
    return Response.json(events)
  }
  await connection();
  const gate = new Promise<void>(resolve => { gates[key] = resolve });
  void gate.then(async () => { events[key + ':delayed'] = await check() });
  if (key !== 'solo') after(async () => {
    const outcome = await check();
    events[key + ':after'] = outcome + ':' + (await headers()).get('x-key');
  });
  await new Promise(resolve => setTimeout(resolve, 50));
  await connection();
  return Response.json({key});
}`);
put("app/status/page.tsx", `import {connection, after} from 'next/server';import {Client} from './client';
export default async function Page(){
  let status='ok'; try { await connection() } catch { status='rejected' }
  after(async () => {try { await connection(); console.log('PAGE-AFTER-ok') } catch { console.log('PAGE-AFTER-rejected') }});
  return <main><span id="page">{status}</span><Client/></main>
}`);
put("app/status/actions.ts", `'use server';import {connection, after} from 'next/server';
export async function action(){
  after(async () => {try { await connection(); console.log('ACTION-AFTER-ok') } catch { console.log('ACTION-AFTER-rejected') }});
  try{await connection();return 'ok'}catch{return 'rejected'}
}`);
put("app/status/client.tsx", `'use client';import {connection} from 'next/server';import {action} from './actions';
export function Client(){return <><button id="client" onClick={async e=>{const b=e.currentTarget;try{await connection();b.textContent='accepted'}catch{b.textContent='rejected'}}}>client</button>
<button id="action" onClick={async e=>{const b=e.currentTarget;b.textContent=await action()}}>action</button></>}`);
put("app/status/layout.tsx", `import {connection, after} from 'next/server';
export default async function Layout({children}:{children:React.ReactNode}){
  after(async () => {try { await connection(); console.log('LAYOUT-AFTER-ok') } catch { console.log('LAYOUT-AFTER-rejected') }});
  let status='ok';try{await connection()}catch{status='rejected'}return <section><span id="layout">{status}</span>{children}</section>}`);
put("public/folio.txt", "fern");
put("proxy.ts", `import {connection, NextResponse} from 'next/server';
import {headers, cookies} from 'next/headers';
export const config={matcher:['/relay','/folio.txt']};
export async function proxy(request: Request){
  if(new URL(request.url).pathname==='/relay'){
    try{await connection();return new Response('ok')}catch{return new Response('rejected')}
  }
  const res = NextResponse.next();
  try{await connection();res.headers.set('X-Live','ok')}catch{res.headers.set('X-Live','rejected')}
  try{res.headers.set('X-Tint',(await headers()).get('x-tint')??'missing')}catch{res.headers.set('X-Tint','rejected')}
  try{res.headers.set('X-Seed',(await cookies()).get('seed')?.value??'missing')}catch{res.headers.set('X-Seed','rejected')}
  return res;
}`);

async function observe(framework) {
  let log = "";
  return withBuiltServer(dir, { framework, onServerOutput: chunk => { log += chunk; } }, async origin => {
    // Exercise the cold helper first in a real Server Component rather than warming it in a handler.
    const page = await fetch(origin + "/status");
    assert.equal(page.status, 200);
    assert.match(await page.text(), /id="page">ok<\/span>/);
    const ask = async key => (await fetch(`${origin}/api/pulse?key=${key}`, { headers: { "x-key": key } })).json();
    assert.deepEqual(await ask("solo"), { key: "solo" });
    assert.deepEqual(await Promise.all([ask("one"), ask("two")]), [{ key: "one" }, { key: "two" }]);
    // Release the original continuations only after all three bodies have arrived.
    let events = await ask("read");
    for (let i = 0; i < 50 && Object.keys(events).length < 5; i++) {
      await new Promise(resolve => setTimeout(resolve, 40));
      events = await ask("read");
    }
    const proxy = await (await fetch(origin + "/relay")).text();
    const file = await fetch(origin + "/folio.txt", { headers: { "x-tint": "gold", cookie: "seed=mint" } });
    assert.equal(file.status, 200);
    assert.equal(await file.text(), "fern");
    const publicProxy = ["x-live", "x-tint", "x-seed"].map(name => file.headers.get(name));
    const { chromium } = await import(pathToFileURL(join(dir, "node_modules/playwright-core/index.mjs")).href);
    const browser = await chromium.launch({ executablePath: process.env.CHROME });
    try {
      const tab = await browser.newPage();
      tab.setDefaultTimeout(10000);
      const results = { events, proxy, publicProxy };
      for (const nav of ["direct", "link"]) {
        await tab.goto(origin + (nav === "link" ? "/" : "/status"), { waitUntil: "networkidle" });
        if (nav === "link") {
          await tab.evaluate(() => { window.sameDocument = true; });
          await tab.locator("a").first().click();
          await tab.waitForSelector("#page");
          assert.equal(await tab.evaluate(() => window.sameDocument), true);
        }
        for (const id of ["action", "client"]) {
          await tab.locator("#" + id).click();
          await tab.waitForFunction(name => document.getElementById(name).textContent !== name, id);
        }
        results[nav] = await Promise.all(["page", "layout", "action", "client"].map(id => tab.locator("#" + id).innerText()));
      }
      for (const caller of ["PAGE", "LAYOUT", "ACTION"]) {
        results[caller] = [...new Set([...log.matchAll(new RegExp(caller + "-AFTER-(ok|rejected)", "g"))].map(match => match[1]))];
      }
      console.log(framework, JSON.stringify(results));
      return results;
    } finally { await browser.close(); }
  });
}
try {
  for (const framework of ["next", "start"]) {
    if (framework === "next") buildNext(dir);
    else { rmSync(join(dir, ".next"), { recursive: true, force: true }); buildMigrated(dir); }
    const phase = framework === "next" ? "rejected" : "ok";
    const render = ["ok", "ok", "ok", "rejected"];
    assert.deepEqual(await observe(framework), {
      events: { "solo:delayed": "ok", "one:after": "ok:one", "two:after": "ok:two", "one:delayed": phase, "two:delayed": phase },
      publicProxy: framework === "next" ? ["ok", "gold", "mint"] : ["rejected", "rejected", "rejected"],
      proxy: "ok", direct: render, link: render, PAGE: [phase], LAYOUT: [phase], ACTION: ["ok"],
    });
  }
} finally { rmSync(dir, { recursive: true, force: true }); }
