// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/query-navigation.mjs next|start [--hooks]
// A default Link may warm its code, but must not cache page data for the previous query.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { buildMigrated, buildNext, withBuiltServer } from './built-fixture.mjs';

const framework = process.argv[2];
const hooks = process.argv.includes('--hooks');
assert.ok(framework === 'next' || framework === 'start');
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const dir = mkdtempSync(join(tmpdir(), 'query-navigation-'));
const write = (file, text) => writeFileSync(join(dir, file), text);
try {
  mkdirSync(join(dir, 'app/reports'), { recursive: true });
  write('package.json', JSON.stringify({ name: 'query-navigation', private: true, type: 'module',
    dependencies: { next: '16.2.0', react: '19.2.7', 'react-dom': '19.2.7' },
    devDependencies: { typescript: '5.9.3', '@types/node': '^24', '@types/react': '^19' },
  }));
  write('app/layout.tsx', `export default function Layout({children}: {children: React.ReactNode}) {
    return <html><body>{children}</body></html>;
  }`);
  if (hooks) {
    assert.equal(framework, 'start', 'beforeLoad is specific to the migrated router');
    write('app/read-view.ts', `import { headers } from 'next/headers';
      export async function readView(hook: string) {
        const view = (await headers()).get('x-view') ?? 'none';
        console.log(hook + ':' + view);
        return view;
      }`);
    write('app/layout.tsx', `import { readView } from './read-view';
      export default async function Layout({children}: {children: React.ReactNode}) {
        const view = await readView('attribute');
        return <html data-view={view}><body>{children}</body></html>;
      }`);
    write('app/reports/layout.tsx', `import { redirect } from 'next/navigation';
      import { readView } from '../read-view';
      export default async function Reports({children}: {children: React.ReactNode}) {
        if (await readView('guard') === 'archive') redirect('/archive');
        return <main>{children}</main>;
      }`);
  }
  write('proxy.ts', `import { NextResponse, type NextRequest } from 'next/server';
    export function proxy(request: NextRequest) {
      const headers = new Headers(request.headers);
      headers.set('x-view', request.nextUrl.searchParams.get('view') ?? 'none');
      return NextResponse.next({request: {headers}});
    }
    export const config = {matcher: ['/reports']};`);
  write('app/reports/page.tsx', `import { headers } from 'next/headers';
    import TeamLink from './team-link';
    export default async function Reports() {
      const view = (await headers()).get('x-view');
      console.log('leaf:' + view);
      return <><p id="view">{view}</p><TeamLink /></>;
    }`);
  write('app/reports/team-link.tsx', `'use client';
    import Link from 'next/link';
    import { useEffect, useState } from 'react';
    export default function TeamLink() {
      const [ready, setReady] = useState(false);
      useEffect(() => setReady(true), []);
      return ready ? <Link href="/reports?view=team">Team</Link> : null;
    }`);
  (framework === 'next' ? buildNext : buildMigrated)(dir);
  const ready = '/reports?view=public';
  let output = '';
  const onServerOutput = chunk => { output += chunk; };
  await withBuiltServer(dir, { framework, ready, nextLocalhost: true, onServerOutput }, async origin => {
    const browser = await chromium.launch();
    try {
      const page = await browser.newPage();
      let pageCalls = 0;
      let documents = 0;
      page.on('request', request => {
        if (request.resourceType() === 'document') documents++;
        if (new URL(request.url()).pathname.startsWith('/_serverFn/')) pageCalls++;
      });
      await page.goto(origin + ready);
      const link = page.getByRole('link', { name: 'Team' });
      await link.waitFor();
      assert.equal(await page.locator('#view').textContent(), 'public');
      output = '';
      await link.hover();
      // Give the router's intent delay and a speculative local RPC time to finish.
      await page.waitForTimeout(500);
      const speculative = pageCalls;
      if (hooks) {
        assert.doesNotMatch(output, /leaf:/);
        assert.match(output, /attribute:public/);
        assert.match(output, /guard:public/);
        assert.equal(await page.locator('html').getAttribute('data-view'), 'public');
        assert.equal(await page.locator('#view').textContent(), 'public');
        output = '';
      }
      await link.click();
      await page.waitForURL('**/reports?view=team');
      await page.waitForFunction(() => document.querySelector('#view')?.textContent === 'team', null, { timeout: 5000 });
      if (hooks) {
        assert.match(output, /guard:team/);
        assert.match(output, /attribute:team/);
        assert.equal(await page.locator('html').getAttribute('data-view'), 'team');
      } else assert.equal(speculative, 0, 'hover must not load page data against the mounted URL');
      output = '';
      await page.goBack();
      await page.waitForURL('**/reports?view=public');
      await page.waitForFunction(() => document.querySelector('#view')?.textContent === 'public');
      if (hooks) {
        assert.match(output, /attribute:public/);
        assert.match(output, /guard:public/);
        assert.equal(await page.locator('html').getAttribute('data-view'), 'public');
      }
      assert.equal(documents, 1, 'query navigation and Back must stay in the same document');
      console.log(`${framework}: hover, query navigation and Back used the expected proxy values`);
    } finally { await browser.close(); }
  });
} finally { rmSync(dir, { recursive: true, force: true }); }
