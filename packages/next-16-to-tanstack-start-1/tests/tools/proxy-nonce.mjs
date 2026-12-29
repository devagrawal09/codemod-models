// node tests/tools/proxy-nonce.mjs [fresh-directory]
// Exercise real streamed hydration, not just the response header or an SSR snapshot.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildNext, buildMigrated, withBuiltServer } from './built-fixture.mjs';

const dir = process.argv[2] ? resolve(process.argv[2]) : mkdtempSync(resolve(tmpdir(), 'proxy-nonce-'));
const write = (name, text) => writeFileSync(resolve(dir, name), text);
if (process.argv[2]) mkdirSync(dir); // Refuse an existing directory before writing or deleting anything.
mkdirSync(resolve(dir, 'app'));
write('package.json', JSON.stringify({ name: 'proxy-nonce', private: true, type: 'module',
  scripts: { build: 'next build', start: 'next start', dev: 'next dev' },
  dependencies: { next: '16.4.6', react: '19.3.1', 'react-dom': '19.3.1' },
  devDependencies: { playwright: '1.65.1', typescript: '5.9.3', '@types/node': '^24', '@types/react': '^19' },
}));
write('next.config.ts', `export default {
  experimental: { cpus: 2 },
  async headers() {
    return [{ source: '/destination', headers: [
      { key: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      { key: 'x-destination-config', value: 'present' },
    ] }];
  },
};`);
write('proxy.ts', `import { NextResponse, type NextRequest } from 'next/server';
export const config = { matcher: ['/', '/alias/destination', '/change/replacement', '/replacement'] };
export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (request.nextUrl.searchParams.has('plain')) return NextResponse.next();
  const nonce = btoa(crypto.randomUUID());
  const policy = "default-src 'self'; script-src 'nonce-" + nonce + "' 'strict-dynamic'" +
    (process.env.NODE_ENV === 'development' ? " 'unsafe-eval'" : '') + "; style-src 'self' 'unsafe-inline'; object-src 'none'" +
    (path === '/replacement' ? "; frame-ancestors 'none'" : '');
  const headers = new Headers(request.headers);
  headers.set('Content-Security-Policy', policy);
  const target = path === '/alias/destination' ? '/destination' : path === '/change/replacement' ? '/replacement' : null;
  const response = target ? NextResponse.rewrite(new URL(target, request.url), { request: { headers } }) : NextResponse.next({ request: { headers } });
  response.headers.set('Content-Security-Policy', policy);
  response.headers.set('x-policy-owner', path);
  response.cookies.set(path === '/replacement' ? 'destination' : 'source', 'present');
  return response;
}`);
write('app/layout.tsx', `import { connection } from 'next/server';
import { headers } from 'next/headers';
export default async function Layout({children}: {children: React.ReactNode}) {
  await connection();
  const language = (await headers()).get('x-example-language') === 'fr' ? 'fr' : 'en';
  return <html lang={language}><body><span id="language">{language}</span>{children}</body></html>;
}`);
write('app/page.tsx', `'use client';
import { useActionState, useEffect, useState } from 'react';
export default function Page() {
  const [result, submit] = useActionState(async (_: string, data: FormData) => data.get('value') === 'example' ? 'submitted' : 'empty', 'idle');
  const [count, set] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  return <><form action={submit}><input type="password" name="value"/><button>Submit</button><output>{result}</output></form>
    <button disabled={!ready} onClick={() => set(count + 1)}>Clicks: {count}</button></>;
}`);

for (const path of ['alias/destination', 'destination', 'change/replacement', 'replacement']) {
  mkdirSync(resolve(dir, 'app', path), { recursive: true });
  write(`app/${path}/page.tsx`, `import Controls from '${path.includes('/') ? '../../' : '../'}page';
export default function Route() { return <><h1>Served ${path}</h1><Controls /></>; }`);
}

async function check(framework) {
  const { chromium } = await import(pathToFileURL(resolve(dir, 'node_modules/playwright/index.mjs')).href);
  await withBuiltServer(dir, { framework, nextLocalhost: true }, async (origin) => {
    const browser = await chromium.launch();
    try {
      // Hold external JavaScript until after the first submit. The inline
      // replay script still runs, with the request nonce, under a strict CSP.
      const slow = await browser.newPage();
      let resume;
      const gate = new Promise(resolve => { resume = resolve; });
      let held = 0;
      let exposed = false;
      slow.on('request', request => { if (request.url().includes('value=example')) exposed = true; });
      await slow.route('**/*', async route => {
        if (route.request().resourceType() === 'script') { held++; await gate; }
        await route.continue();
      });
      try {
        await slow.goto(origin, { waitUntil: 'commit' });
        await slow.locator('input').fill('example', { timeout: 10000 });
        await slow.getByText('Submit', { exact: true }).click({ timeout: 5000, noWaitAfter: true });
        assert.ok(held > 0);
      } finally { resume(); }
      await slow.getByText('submitted', { exact: true }).waitFor({ timeout: 15000 });
      assert.equal(exposed, false);
      assert.equal(new URL(slow.url()).search, '');
      const nonces = await Promise.all(['/', '/', '/alias/destination', '/change/replacement', '/replacement'].map(async (path, index) => {
        const language = index % 2 ? 'en' : 'fr';
        const page = await browser.newPage({ extraHTTPHeaders: { 'x-example-language': language } });
        const response = await page.goto(origin + path);
        const target = path.split('/').at(-1);
        assert.equal(response.headers()['x-policy-owner'], path, `${framework}: policy owner for ${path}`);
        assert.deepEqual((await response.headerValues('set-cookie')).map(v => v.split('=')[0]), [path === '/replacement' ? 'destination' : 'source']);
        assert.equal(await response.headerValue('x-destination-config'), null);
        const policy = response.headers()['content-security-policy'];
        assert.equal(policy.includes("frame-ancestors 'none'"), path === '/replacement', `${framework}: destination policy for ${path}`);
        assert.match(policy, /script-src 'nonce-[^']+' 'strict-dynamic'/);
        assert.doesNotMatch(policy.split(';').find(d => d.includes('script-src')), /unsafe-inline/);
        const nonce = policy.match(/'nonce-([^']+)'/)[1];
        assert.ok(await page.evaluate(n => [...document.scripts].some(s => s.nonce === n), nonce), `${framework}: no matching script nonce`);
        await page.getByRole('button', { name: 'Clicks: 0' }).click({ timeout: 15000 });
        await page.getByText('Clicks: 1').waitFor({ timeout: 10000 });
        const html = await response.text();
        if (target) {
          assert.ok(html.includes(`<h1>Served ${target}</h1>`), `${framework}: SSR did not render ${target}`);
          assert.equal(await page.locator('h1').textContent(), `Served ${target}`);
        }
        assert.ok(new RegExp(`<html[^>]* lang="${language}"`).test(html));
        const missing = await page.evaluate(([text, expected]) => {
          const doc = new DOMParser().parseFromString(text, 'text/html');
          return [...doc.scripts].filter(script => (!script.type || /^(?:module|(?:text|application)\/javascript)$/i.test(script.type)) && script.nonce !== expected).length;
        }, [html, nonce]);
        assert.equal(missing, 0, `${framework}: executable script missing request nonce`);
        assert.equal(await page.locator('html').getAttribute('lang'), language);
        assert.equal(await page.locator('#language').textContent(), language);
        // Parser-inserted, not dynamically appended by a script trusted under strict-dynamic.
        const blocked = await page.evaluate(() => new Promise(resolve => {
          const frame = document.createElement('iframe');
          frame.srcdoc = '<script>window.unauthorized = true</script>';
          frame.onload = () => resolve(frame.contentWindow.unauthorized === undefined);
          document.body.appendChild(frame);
        }));
        assert.equal(blocked, true);
        return nonce;
      }));
      assert.equal(new Set(nonces).size, nonces.length);
      const direct = await slow.goto(`${origin}/destination`);
      assert.equal(await direct.headerValue('x-destination-config'), 'present');
      assert.equal(await direct.headerValue('content-security-policy'), "frame-ancestors 'none'");
      const plain = await slow.goto(`${origin}/?plain`);
      assert.equal(await plain.headerValue('content-security-policy'), null);
      assert.equal(await slow.evaluate(text => new DOMParser().parseFromString(text, 'text/html').querySelectorAll('script[nonce]').length, await plain.text()), 0);
      console.log(`${framework}: distinct nonces, hydrated buttons, unauthorized scripts blocked, no-policy control passed`);
    } finally { await browser.close(); }
  });
}
try {
  buildNext(dir);
  await check('next');
  await check('next-dev');
  rmSync(resolve(dir, '.next'), { recursive: true, force: true });
  buildMigrated(dir);
  await check('start');
  await check('dev');
} finally { if (!process.argv[2]) rmSync(dir, { recursive: true, force: true }); }
