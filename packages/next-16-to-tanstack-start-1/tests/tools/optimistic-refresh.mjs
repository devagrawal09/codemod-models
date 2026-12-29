// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs node tests/tools/optimistic-refresh.mjs next|start
// A keyed child loses its state if an optimistic move briefly rolls back between two list parents.
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { buildMigrated, buildNext, withBuiltServer } from './built-fixture.mjs';

const framework = process.argv[2];
assert.ok(framework === 'next' || framework === 'start');
const { chromium } = await import(pathToFileURL(resolve(process.env.PLAYWRIGHT_MODULE)).href);
const dir = mkdtempSync(join(tmpdir(), 'optimistic-refresh-'));
const write = (path, value = '') => writeFileSync(join(dir, path), value);
try {
  mkdirSync(join(dir, 'app'));
  write('package.json', JSON.stringify({ name: 'optimistic-refresh', private: true, type: 'module',
    dependencies: { next: '16.2.0', react: '19.2.7', 'react-dom': '19.2.7' },
    devDependencies: { typescript: '5.9.3', '@types/node': '^24', '@types/react': '^19' },
  }));
  write('app/layout.tsx', `export default function Layout({children}: {children: React.ReactNode}) {
    return <html><body>{children}</body></html>;
  }`);
  // Hold the mutation until the inputs have been edited, then hold the page load independently.
  write('app/gate.ts', `import { existsSync, writeFileSync } from 'node:fs';
    import { setTimeout as sleep } from 'node:timers/promises';
    export async function gate(name: string) {
      writeFileSync(name + '.started', '');
      const end = Date.now() + 15000;
      while (!existsSync(name + '.released')) {
        if (Date.now() > end) throw Error(name + ' timed out');
        await sleep(10);
      }
    }`);
  write('app/actions.ts', `'use server';
    import { revalidatePath } from 'next/cache';
    import { gate } from './gate';
    export async function move() {
      await gate('move');
      revalidatePath('/', 'layout');
      return 'saved';
    }`);
  write('app/page.tsx', `import { existsSync } from 'node:fs';
    import { headers } from 'next/headers';
    import { gate } from './gate';
    import Lists from './lists';
    export default async function Page() {
      await headers();
      const version = !existsSync('move.released') ? 0 : existsSync('reload.started') ? 2 : 1;
      if (version === 1) await gate('reload');
      return <Lists version={version}/>;
    }`);
  write('app/lists.tsx', `'use client';
    import { useLayoutEffect, useOptimistic, useState, useTransition } from 'react';
    import { useRouter } from 'next/navigation';
    import { move } from './actions';
    function Editor() {
      const [value, set] = useState('');
      return <div role="dialog"><input/><input value={value} onChange={e => set(e.target.value)}/></div>;
    }
    export default function Lists({version}: {version: number}) {
      const router = useRouter();
      const [shown, optimistic] = useOptimistic(version > 0);
      const [pending, start] = useTransition();
      const [edit, open] = useState(false);
      useLayoutEffect(() => { console.log('lane:' + shown); }, [shown]);
      return <main data-version={version} data-pending={pending}>
        <button onClick={() => { start(async () => { optimistic(true); console.log('result:' + await move()); }); open(true); }}>Move</button>
        <button onClick={() => router.refresh()}>Refresh</button>
        {[false, true].map(lane => <ul key={String(lane)}>{shown === lane && <li key="item">Item {edit && <Editor/>}</li>}</ul>)}
      </main>;
    }`);
  (framework === 'next' ? buildNext : buildMigrated)(dir);
  const browser = await chromium.launch();
  try {
    await withBuiltServer(dir, { framework, nextLocalhost: true }, async origin => {
      for (const overlap of [false, true]) {
        for (const name of ['move', 'reload']) for (const event of ['started', 'released']) {
          rmSync(join(dir, `${name}.${event}`), { force: true });
        }
        const page = await browser.newPage();
        const commits = [];
        page.on('console', msg => { if (msg.text().startsWith('lane:')) commits.push(msg.text()); });
        await page.goto(origin);
        const result = page.waitForEvent('console', msg => msg.text() === 'result:saved');
        result.catch(() => {}); // A failed assertion also closes the page.
        await page.getByText('Move', { exact: true }).click();
        const fields = page.getByRole('textbox');
        await fields.first().fill('plain');
        await fields.last().fill('controlled');
        write('move.released');
        const end = Date.now() + 10000;
        while (!existsSync(join(dir, 'reload.started'))) {
          assert.ok(Date.now() < end, 'the action did not reload the page');
          await sleep(10);
        }
        // Observe several frames with stale server props. The action result itself may already
        // have arrived (Next streams it before the new tree), but the card must not move back.
        await page.evaluate(() => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done))));
        const check = async () => {
          assert.deepEqual(commits, ['lane:false', 'lane:true'], `optimistic rollback (overlap=${overlap}): ${commits}`);
          assert.deepEqual(await fields.evaluateAll(nodes => nodes.map(node => node.value)), ['plain', 'controlled']);
        };
        try {
          await check();
          if (overlap) await page.getByText('Refresh', { exact: true }).click();
        } finally { write('reload.released'); }
        await result;
        // A second render sees the first one's marker. Require that newer data, not just a click.
        await page.locator(`main[data-version="${overlap ? 2 : 1}"][data-pending=false]`).waitFor();
        await check();
        await page.close();
        console.log(`${framework}: optimistic move preserved both inputs (overlap=${overlap})`);
      }
    });
  } finally { await browser.close(); }
} finally { rmSync(dir, { recursive: true, force: true }); }
